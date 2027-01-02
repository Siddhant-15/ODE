process.env.LOG_LEVEL = "silent"

const test = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")

const { createApp, mongoReadyPingMs, checkMongoReadiness } = require("../src/server")

function fakeMongoose({ readyState = 1, ping } = {}) {
  return {
    connection: {
      readyState,
      db: {
        admin: () => ({ ping: ping || (async () => ({ ok: 1 })) }),
      },
    },
  }
}

test("mongoReadyPingMs defaults to 1500 and rejects invalid values", () => {
  assert.equal(mongoReadyPingMs({}), 1500)
  assert.equal(mongoReadyPingMs({ MONGO_READY_PING_MS: "2500" }), 2500)
  for (const bad of ["0", "-100", "abc", "12.5", "Infinity", "999999"]) {
    assert.equal(mongoReadyPingMs({ MONGO_READY_PING_MS: bad }), 1500)
  }
})

test("checkMongoReadiness distinguishes disconnected, connecting, connected, ping-error, and ping-timeout", async () => {
  assert.deepEqual(await checkMongoReadiness({ mongooseRef: fakeMongoose({ readyState: 0 }) }), { ok: false, state: "not-connected" })
  assert.deepEqual(await checkMongoReadiness({ mongooseRef: fakeMongoose({ readyState: 2 }) }), { ok: false, state: "not-connected" })
  assert.deepEqual(await checkMongoReadiness({ mongooseRef: fakeMongoose({ readyState: 1 }) }), { ok: true, state: "connected" })
  assert.deepEqual(
    await checkMongoReadiness({
      mongooseRef: fakeMongoose({ readyState: 1, ping: async () => { throw new Error("secret uri leak") } }),
    }),
    { ok: false, state: "ping-error" }
  )
  assert.deepEqual(
    await checkMongoReadiness({
      mongooseRef: fakeMongoose({ readyState: 1, ping: () => new Promise(() => {}) }),
      timeoutMs: 30,
    }),
    { ok: false, state: "ping-timeout" }
  )
})

test("/ready preserves backward-compatible fields and HTTP 200/503 semantics", async () => {
  const app = createApp({
    checks: {
      mongo: async () => ({ ok: false, state: "ping-timeout" }),
      redis: async () => true,
    },
  })
  const server = http.createServer(app)
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  const { port } = server.address()
  try {
    const res = await fetch(`http://127.0.0.1:${port}/ready`)
    const body = await res.json()
    assert.equal(res.status, 503)
    assert.equal(body.ready, false)
    assert.equal(body.mongo, "down")
    assert.equal(body.mongoState, "ping-timeout")
    assert.equal(body.redis, "up")
    assert.equal(typeof body.coordination, "string")
  } finally {
    await new Promise((r) => server.close(r))
  }
})

test("clearTimeout is called once when ping succeeds or rejects", async () => {
  const origClear = global.clearTimeout
  let cleared = 0
  global.clearTimeout = (t) => {
    cleared += 1
    return origClear(t)
  }
  try {
    cleared = 0
    const okRes = await checkMongoReadiness({ mongooseRef: fakeMongoose({ readyState: 1 }), timeoutMs: 1000 })
    assert.deepEqual(okRes, { ok: true, state: "connected" })
    assert.equal(cleared, 1)

    cleared = 0
    const errRes = await checkMongoReadiness({
      mongooseRef: fakeMongoose({ readyState: 1, ping: async () => { throw new Error("boom") } }),
      timeoutMs: 1000,
    })
    assert.deepEqual(errRes, { ok: false, state: "ping-error" })
    assert.equal(cleared, 1)
  } finally {
    global.clearTimeout = origClear
  }
})

test("/ready returns HTTP 200 when MongoDB and Redis are healthy", async () => {
  const app = createApp({
    checks: {
      mongo: async () => ({ ok: true, state: "connected" }),
      redis: async () => true,
    },
  })
  const server = http.createServer(app)
  await new Promise((r) => server.listen(0, "127.0.0.1", r))
  const { port } = server.address()
  try {
    const res = await fetch(`http://127.0.0.1:${port}/ready`)
    const body = await res.json()
    assert.equal(res.status, 200)
    assert.equal(body.ready, true)
    assert.equal(body.shuttingDown, false)
    assert.equal(body.mongo, "up")
    assert.equal(body.mongoState, "connected")
    assert.equal(body.redis, "up")
    assert.equal(body.coordination, "single-instance")
  } finally {
    await new Promise((r) => server.close(r))
  }
})
