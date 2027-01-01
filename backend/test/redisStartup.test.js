process.env.LOG_LEVEL = "silent"

const test = require("node:test")
const assert = require("node:assert/strict")
const EventEmitter = require("node:events")

const redisModulePath = require.resolve("redis")
const ioredisModulePath = require.resolve("ioredis")
const coordinationPath = require.resolve("../src/services/coordination")

function loadCoordinationWithMocks({ createClientImpl, ioredisCtor } = {}) {
  const prevRedis = require.cache[redisModulePath]
  const prevIoredis = require.cache[ioredisModulePath]
  const prevCoord = require.cache[coordinationPath]

  delete require.cache[coordinationPath]
  if (createClientImpl) {
    require.cache[redisModulePath] = {
      id: redisModulePath,
      filename: redisModulePath,
      loaded: true,
      exports: { createClient: createClientImpl },
    }
  }
  if (ioredisCtor) {
    require.cache[ioredisModulePath] = {
      id: ioredisModulePath,
      filename: ioredisModulePath,
      loaded: true,
      exports: ioredisCtor,
    }
  }
  const coordination = require("../src/services/coordination")
  const restore = () => {
    if (prevRedis) require.cache[redisModulePath] = prevRedis
    else delete require.cache[redisModulePath]
    if (prevIoredis) require.cache[ioredisModulePath] = prevIoredis
    else delete require.cache[ioredisModulePath]
    if (prevCoord) require.cache[coordinationPath] = prevCoord
    else delete require.cache[coordinationPath]
  }
  coordination._restoreCache = restore
  return coordination
}

function makeFakeClient({ connectImpl, onDestroy } = {}) {
  const c = new EventEmitter()
  c.isReady = true
  c.status = "ready"
  c.connectCalls = 0
  c.connect = async () => {
    c.connectCalls += 1
    if (connectImpl) return connectImpl(c)
    c.emit("ready")
  }
  c.duplicate = () => makeFakeClient({ connectImpl, onDestroy })
  c.destroy = () => { if (onDestroy) onDestroy(c) }
  c.disconnect = async () => { if (onDestroy) onDestroy(c) }
  c.quit = async () => {}
  return c
}

const sentinelCfg = {
  mode: "sentinel",
  sentinels: [{ host: "127.0.0.1", port: 26379 }],
  name: "mymaster",
}

// ---------- Standalone ----------

test("standalone rediss:// connects with finite connectTimeout and no unnecessary tls override", async () => {
  const seenOpts = []
  const coordination = loadCoordinationWithMocks({
    createClientImpl: (opts) => {
      seenOpts.push(opts)
      return makeFakeClient()
    },
  })

  try {
    const res = await coordination.init("rediss://default:fake@example.upstash.io:6379")
    assert.equal(res.enabled, true)
    assert.equal(res.mode, "standalone")
    assert.equal(seenOpts.length, 2) // pub + lock (sub is pub.duplicate())
    for (const opts of seenOpts) {
      assert.equal(opts.url, "rediss://default:fake@example.upstash.io:6379")
      assert.equal(opts.socket.connectTimeout, 5000)
      assert.equal("tls" in opts.socket, false)
    }
  } finally {
    await coordination.shutdown()
  }
})

test("standalone partial connection failure cleans up all three clients", async () => {
  let destroyed = 0
  let callIndex = 0
  const coordination = loadCoordinationWithMocks({
    createClientImpl: () => {
      const idx = callIndex++
      return makeFakeClient({
        connectImpl: async () => {
          if (idx === 1) throw new Error("Socket closed unexpectedly")
        },
        onDestroy: () => { destroyed += 1 },
      })
    },
  })

  await assert.rejects(
    () => coordination.init("rediss://default:fake@example.upstash.io:6379"),
    /Socket closed unexpectedly/
  )
  assert.equal(destroyed, 3)
  assert.equal(coordination.isEnabled(), false)
})

test("standalone startup timeout rejects hanging connect and destroys clients", async () => {
  let destroyed = 0
  const prevTimeout = process.env.REDIS_STARTUP_TIMEOUT_MS
  process.env.REDIS_STARTUP_TIMEOUT_MS = "50"
  const coordination = loadCoordinationWithMocks({
    createClientImpl: () =>
      makeFakeClient({
        connectImpl: () => new Promise(() => {}),
        onDestroy: () => { destroyed += 1 },
      }),
  })

  try {
    await assert.rejects(
      () => coordination.init("rediss://default:fake@example.upstash.io:6379"),
      /not reachable within 50 ms/
    )
    assert.equal(destroyed, 3)
    assert.equal(coordination.isEnabled(), false)
  } finally {
    if (prevTimeout === undefined) delete process.env.REDIS_STARTUP_TIMEOUT_MS
    else process.env.REDIS_STARTUP_TIMEOUT_MS = prevTimeout
  }
})

test("standalone init can retry safely and succeed after a failed attempt", async () => {
  let attempt = 0
  const coordination = loadCoordinationWithMocks({
    createClientImpl: () => {
      const current = attempt++
      return makeFakeClient({
        connectImpl: async () => {
          if (current < 2) throw new Error("temporary outage")
        },
      })
    },
  })

  try {
    await assert.rejects(
      () => coordination.init("rediss://default:fake@example.upstash.io:6379"),
      /temporary outage/
    )
    assert.equal(coordination.isEnabled(), false)

    const res = await coordination.init("rediss://default:fake@example.upstash.io:6379")
    assert.equal(res.enabled, true)
    assert.equal(coordination.isEnabled(), true)
  } finally {
    await coordination.shutdown()
  }
})

// ---------- Timeout validation ----------

test("invalid REDIS_STARTUP_TIMEOUT_MS and REDIS_CONNECT_TIMEOUT_MS are rejected with RedisConfigError", async () => {
  const prevStart = process.env.REDIS_STARTUP_TIMEOUT_MS
  const prevConn = process.env.REDIS_CONNECT_TIMEOUT_MS
  const coordination = loadCoordinationWithMocks({
    createClientImpl: () => makeFakeClient(),
  })

  try {
    for (const bad of ["abc", "-1", "Infinity", "NaN"]) {
      process.env.REDIS_STARTUP_TIMEOUT_MS = bad
      await assert.rejects(
        () => coordination.init("rediss://default:fake@example.upstash.io:6379"),
        (err) => err.code === "REDIS_CONFIG" && /REDIS_STARTUP_TIMEOUT_MS/.test(err.message) && !err.message.includes("fake")
      )
    }
    delete process.env.REDIS_STARTUP_TIMEOUT_MS

    for (const bad of ["0", "-5", "not-a-number", "Infinity"]) {
      process.env.REDIS_CONNECT_TIMEOUT_MS = bad
      await assert.rejects(
        () => coordination.init("rediss://default:fake@example.upstash.io:6379"),
        (err) => err.code === "REDIS_CONFIG" && /REDIS_CONNECT_TIMEOUT_MS/.test(err.message) && !err.message.includes("fake")
      )
    }
  } finally {
    if (prevStart === undefined) delete process.env.REDIS_STARTUP_TIMEOUT_MS
    else process.env.REDIS_STARTUP_TIMEOUT_MS = prevStart
    if (prevConn === undefined) delete process.env.REDIS_CONNECT_TIMEOUT_MS
    else process.env.REDIS_CONNECT_TIMEOUT_MS = prevConn
  }
})

// ---------- Sentinel ----------

test("sentinel initializes cleanly and preserves reconnect supervision after success", async () => {
  const clients = []
  function FakeRedis() {
    const c = makeFakeClient()
    clients.push(c)
    return c
  }
  const coordination = loadCoordinationWithMocks({ ioredisCtor: FakeRedis })

  try {
    const res = await coordination.init(sentinelCfg)
    assert.equal(res.enabled, true)
    assert.equal(res.mode, "sentinel")
    assert.equal(clients.length, 3)

    // Supervisor should still reconnect after successful init
    const before = clients[0].connectCalls
    clients[0].emit("end")
    await new Promise((r) => setTimeout(r, 150))
    assert.equal(clients[0].connectCalls, before + 1)
  } finally {
    await coordination.shutdown()
  }
})

test("sentinel partial connection failure cleans up all three clients and stops supervisor reconnects", async () => {
  const clients = []
  let destroyed = 0
  let idx = 0
  function FakeRedis() {
    const current = idx++
    const c = makeFakeClient({
      connectImpl: async () => {
        if (current === 2) throw new Error("rawLock connect failed")
      },
      onDestroy: () => { destroyed += 1 },
    })
    clients.push(c)
    return c
  }
  const coordination = loadCoordinationWithMocks({ ioredisCtor: FakeRedis })

  await assert.rejects(() => coordination.init(sentinelCfg), /rawLock connect failed/)
  assert.equal(destroyed, 3)
  assert.equal(coordination.isEnabled(), false)

  // Emitting 'end' repeatedly after failed startup must NOT trigger supervisor reconnects
  const callsBefore = clients[0].connectCalls
  clients[0].emit("end")
  clients[0].emit("end")
  clients[0].emit("end")
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(clients[0].connectCalls, callsBefore)
})

test("sentinel repeated end events schedule only one reconnect timer", async () => {
  const clients = []
  function FakeRedis() {
    const c = makeFakeClient()
    clients.push(c)
    return c
  }
  const coordination = loadCoordinationWithMocks({ ioredisCtor: FakeRedis })

  try {
    await coordination.init(sentinelCfg)
    const before = clients[0].connectCalls
    clients[0].emit("end")
    clients[0].emit("end")
    clients[0].emit("end")
    await new Promise((r) => setTimeout(r, 250))
    assert.equal(clients[0].connectCalls, before + 1)
  } finally {
    await coordination.shutdown()
    coordination._restoreCache()
  }
})

test("sentinel startup timeout cleans up all three clients and allows retry", async () => {
  const prevTimeout = process.env.REDIS_STARTUP_TIMEOUT_MS
  process.env.REDIS_STARTUP_TIMEOUT_MS = "50"
  let round = 0
  let destroyed = 0
  function FakeRedis() {
    const currentRound = round
    return makeFakeClient({
      connectImpl: () => (currentRound === 0 ? new Promise(() => {}) : Promise.resolve()),
      onDestroy: () => { destroyed += 1 },
    })
  }
  const coordination = loadCoordinationWithMocks({ ioredisCtor: FakeRedis })

  try {
    await assert.rejects(() => coordination.init(sentinelCfg), /not reachable within 50 ms/)
    assert.equal(destroyed, 3)
    assert.equal(coordination.isEnabled(), false)

    round = 1
    const res = await coordination.init(sentinelCfg)
    assert.equal(res.enabled, true)
    assert.equal(coordination.isEnabled(), true)
  } finally {
    await coordination.shutdown()
    coordination._restoreCache()
    if (prevTimeout === undefined) delete process.env.REDIS_STARTUP_TIMEOUT_MS
    else process.env.REDIS_STARTUP_TIMEOUT_MS = prevTimeout
  }
})

test("standalone timeout race: destroy rejects pending connect without double cleanup or unhandled rejection", async () => {
  const prevTimeout = process.env.REDIS_STARTUP_TIMEOUT_MS
  process.env.REDIS_STARTUP_TIMEOUT_MS = "40"
  let round = 0
  let destroyed = 0
  const coordination = loadCoordinationWithMocks({
    createClientImpl: () => {
      const currentRound = round
      let rejectPending = null
      const c = makeFakeClient({
        connectImpl: () =>
          currentRound === 0
            ? new Promise((_res, rej) => { rejectPending = rej })
            : Promise.resolve(),
        onDestroy: () => {
          destroyed += 1
          if (rejectPending) {
            const rej = rejectPending
            rejectPending = null
            rej(new Error("client destroyed during connect"))
          }
        },
      })
      return c
    },
  })

  try {
    await assert.rejects(
      () => coordination.init("rediss://default:fake@example.upstash.io:6379"),
      /not reachable within 40 ms/
    )
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(destroyed, 3)
    assert.equal(coordination.isEnabled(), false)

    round = 1
    const res = await coordination.init("rediss://default:fake@example.upstash.io:6379")
    assert.equal(res.enabled, true)
    assert.equal(coordination.isEnabled(), true)
  } finally {
    await coordination.shutdown()
    coordination._restoreCache()
    if (prevTimeout === undefined) delete process.env.REDIS_STARTUP_TIMEOUT_MS
    else process.env.REDIS_STARTUP_TIMEOUT_MS = prevTimeout
  }
})

test("sentinel timeout race: destroy rejects pending connect without double cleanup or unhandled rejection", async () => {
  const prevTimeout = process.env.REDIS_STARTUP_TIMEOUT_MS
  process.env.REDIS_STARTUP_TIMEOUT_MS = "40"
  let round = 0
  let destroyed = 0
  function FakeRedis() {
    const currentRound = round
    let rejectPending = null
    return makeFakeClient({
      connectImpl: () =>
        currentRound === 0
          ? new Promise((_res, rej) => { rejectPending = rej })
          : Promise.resolve(),
      onDestroy: () => {
        destroyed += 1
        if (rejectPending) {
          const rej = rejectPending
          rejectPending = null
          rej(new Error("sentinel client destroyed during connect"))
        }
      },
    })
  }
  const coordination = loadCoordinationWithMocks({ ioredisCtor: FakeRedis })

  try {
    await assert.rejects(() => coordination.init(sentinelCfg), /not reachable within 40 ms/)
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(destroyed, 3)
    assert.equal(coordination.isEnabled(), false)

    round = 1
    const res = await coordination.init(sentinelCfg)
    assert.equal(res.enabled, true)
    assert.equal(coordination.isEnabled(), true)
  } finally {
    await coordination.shutdown()
    coordination._restoreCache()
    if (prevTimeout === undefined) delete process.env.REDIS_STARTUP_TIMEOUT_MS
    else process.env.REDIS_STARTUP_TIMEOUT_MS = prevTimeout
  }
})
