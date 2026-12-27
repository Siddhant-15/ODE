process.env.LOG_LEVEL = "silent"
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-for-vercel-handler-tests"
process.env.CLIENT_ORIGIN = "https://frontend-ten-taupe-51.vercel.app,http://localhost:3001"

const test = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")
const mongoose = require("mongoose")

const vercelServer = require("../api/index.js")
const { createVercelServer, app: exportedApp, io: exportedIo } = vercelServer
const connectDB = require("../src/config/db")
const { resetConnectionCache } = connectDB

function serveOnce(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address()
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise((r) => {
            server.closeAllConnections && server.closeAllConnections()
            server.close(() => r())
          }),
      })
    })
  })
}

test("api/index.js exports a Node http.Server with Express app and Socket.IO attached", () => {
  assert.ok(vercelServer instanceof http.Server)
  assert.equal(typeof createVercelServer, "function")
  assert.ok(exportedApp)
  assert.ok(exportedIo)
  assert.strictEqual(exportedApp.get("io"), exportedIo)
})

test("/health works without connecting to MongoDB or Redis", async () => {
  let dbCalls = 0
  let redisCalls = 0
  const { server } = createVercelServer({
    dbConnect: async () => {
      dbCalls += 1
    },
    initCoordination: async () => {
      redisCalls += 1
      return { enabled: false }
    },
    requireRedis: false,
  })
  const { url, close } = await serveOnce(server)
  try {
    const res = await fetch(`${url}/health`)
    const body = await res.json()
    assert.equal(res.status, 200)
    assert.equal(body.ok, true)
    assert.equal(typeof body.uptimeSec, "number")
    assert.equal(dbCalls, 0)
    assert.equal(redisCalls, 0)
  } finally {
    await close()
  }
})

test("OPTIONS preflight returns CORS headers for allowed origin without connecting to MongoDB or Redis", async () => {
  let dbCalls = 0
  let redisCalls = 0
  const { server } = createVercelServer({
    dbConnect: async () => {
      dbCalls += 1
    },
    initCoordination: async () => {
      redisCalls += 1
      return { enabled: false }
    },
    requireRedis: false,
  })
  const { url, close } = await serveOnce(server)
  try {
    const res = await fetch(`${url}/auth/refresh`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://frontend-ten-taupe-51.vercel.app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type,Authorization,X-ODE-CSRF",
      },
    })
    assert.equal(res.status, 204)
    assert.equal(res.headers.get("access-control-allow-origin"), "https://frontend-ten-taupe-51.vercel.app")
    assert.equal(res.headers.get("access-control-allow-credentials"), "true")
    assert.equal(dbCalls, 0)
    assert.equal(redisCalls, 0)
  } finally {
    await close()
  }
})

test("DB initialization failure returns controlled 503 without exiting or leaking secrets", async () => {
  const { server } = createVercelServer({
    dbConnect: async () => {
      throw new Error("mongodb+srv://secret-user:secret-pass@cluster.example.net/db failed")
    },
    initCoordination: async () => ({ enabled: false }),
    requireRedis: false,
  })
  const { url, close } = await serveOnce(server)
  try {
    const res = await fetch(`${url}/auth/refresh`, {
      method: "POST",
      headers: { "X-ODE-CSRF": "1" },
    })
    const body = await res.json()
    assert.equal(res.status, 503)
    assert.deepEqual(body, { message: "Service temporarily unavailable" })
    const raw = JSON.stringify(body)
    assert.equal(raw.includes("secret-pass"), false)
    assert.equal(raw.includes("mongodb+srv"), false)
  } finally {
    await close()
  }
})

test("fails closed with 503 when requireRedis is true and Redis is not configured", async () => {
  let dbCalls = 0
  const { server } = createVercelServer({
    dbConnect: async () => {
      dbCalls += 1
    },
    initCoordination: async () => ({ enabled: false }),
    requireRedis: true,
    env: {},
  })
  const { url, close } = await serveOnce(server)
  try {
    const res = await fetch(`${url}/auth/refresh`, {
      method: "POST",
      headers: { "X-ODE-CSRF": "1" },
    })
    assert.equal(res.status, 503)
    assert.equal(dbCalls, 0)
  } finally {
    await close()
  }
})

test("concurrent requests share a single deduplicated initialization promise", async () => {
  let dbCalls = 0
  let redisCalls = 0
  const { server } = createVercelServer({
    dbConnect: async () => {
      dbCalls += 1
      await new Promise((r) => setTimeout(r, 25))
    },
    initCoordination: async () => {
      redisCalls += 1
      return { enabled: false }
    },
    requireRedis: false,
  })
  const { url, close } = await serveOnce(server)
  try {
    const [r1, r2, r3] = await Promise.all([
      fetch(`${url}/auth/refresh`, { method: "POST" }),
      fetch(`${url}/auth/refresh`, { method: "POST" }),
      fetch(`${url}/auth/refresh`, { method: "POST" }),
    ])
    assert.equal(r1.status, 403)
    assert.equal(r2.status, 403)
    assert.equal(r3.status, 403)
    assert.equal(dbCalls, 1)
    assert.equal(redisCalls, 1)
  } finally {
    await close()
  }
})

test("connectDB reuses in-flight promise and throws without calling process.exit on failure", async () => {
  const originalConnect = mongoose.connect
  const originalExit = process.exit
  let exitCalled = false
  let calls = 0
  resetConnectionCache()

  process.exit = () => {
    exitCalled = true
  }
  mongoose.connect = async () => {
    calls += 1
    await new Promise((r) => setTimeout(r, 20))
    throw new Error("connect refused")
  }

  try {
    const [r1, r2] = await Promise.allSettled([
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
    ])
    assert.equal(r1.status, "rejected")
    assert.equal(r2.status, "rejected")
    assert.equal(calls, 1)
    assert.equal(exitCalled, false)
  } finally {
    mongoose.connect = originalConnect
    process.exit = originalExit
    resetConnectionCache()
  }
})

test("connectDB reuses established connection and reconnects after disconnect without duplicate connects", async () => {
  const originalConnect = mongoose.connect
  const originalReadyStateDesc = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState")
  let state = 0
  let calls = 0
  resetConnectionCache()

  Object.defineProperty(mongoose.connection, "readyState", {
    configurable: true,
    get: () => state,
  })

  mongoose.connect = async () => {
    calls += 1
    await new Promise((r) => setTimeout(r, 20))
    state = 1
    return { connection: mongoose.connection }
  }

  try {
    const [c1, c2] = await Promise.all([
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
    ])
    assert.strictEqual(c1, mongoose.connection)
    assert.strictEqual(c2, mongoose.connection)
    assert.equal(calls, 1)

    const c3 = await connectDB("mongodb://127.0.0.1:27017/test")
    assert.strictEqual(c3, mongoose.connection)
    assert.equal(calls, 1)

    state = 0
    mongoose.connection.emit("disconnected")
    assert.equal(global.__odeMongoConnectPromise, null)

    const [r1, r2, r3] = await Promise.all([
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
    ])
    assert.strictEqual(r1, mongoose.connection)
    assert.strictEqual(r2, mongoose.connection)
    assert.strictEqual(r3, mongoose.connection)
    assert.equal(calls, 2)

    global.__odeMongoConnectPromise = Promise.resolve(mongoose.connection)
    resetConnectionCache()
    assert.equal(global.__odeMongoConnectPromise, null)
  } finally {
    mongoose.connect = originalConnect
    if (originalReadyStateDesc) {
      Object.defineProperty(mongoose.connection, "readyState", originalReadyStateDesc)
    } else {
      delete mongoose.connection.readyState
    }
    resetConnectionCache()
  }
})
