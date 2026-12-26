process.env.LOG_LEVEL = "silent"
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-for-vercel-handler-tests"
process.env.CLIENT_ORIGIN = "https://frontend-ten-taupe-51.vercel.app,http://localhost:3001"

const test = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")
const mongoose = require("mongoose")

const vercelHandler = require("../api/index.js")
const { createVercelHandler, getApp } = vercelHandler
const connectDB = require("../src/config/db")
const { resetConnectionCache } = connectDB

function serveOnce(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler)
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address()
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(() => r())),
      })
    })
  })
}

test("api/index.js exports a handler function and does not start Socket.IO", () => {
  assert.equal(typeof vercelHandler, "function")
  assert.equal(typeof createVercelHandler, "function")
  const app = getApp()
  assert.equal(app.get("io"), undefined)
})

test("getApp reuses the same Express application instance across calls", () => {
  assert.strictEqual(getApp(), getApp())
})

test("/health works without connecting to MongoDB", async () => {
  let dbCalls = 0
  const handler = createVercelHandler({
    dbConnect: async () => {
      dbCalls += 1
    },
  })
  const { url, close } = await serveOnce(handler)
  try {
    const res = await fetch(`${url}/health`)
    const body = await res.json()
    assert.equal(res.status, 200)
    assert.equal(body.ok, true)
    assert.equal(typeof body.uptimeSec, "number")
    assert.equal(dbCalls, 0)
  } finally {
    await close()
  }
})

test("OPTIONS preflight returns CORS headers for allowed origin without connecting to MongoDB", async () => {
  let dbCalls = 0
  const handler = createVercelHandler({
    dbConnect: async () => {
      dbCalls += 1
    },
  })
  const { url, close } = await serveOnce(handler)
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
  } finally {
    await close()
  }
})

test("DB connection failure returns controlled 503 without exiting or leaking secrets", async () => {
  const handler = createVercelHandler({
    dbConnect: async () => {
      throw new Error("mongodb+srv://secret-user:secret-pass@cluster.example.net/db failed")
    },
  })
  const { url, close } = await serveOnce(handler)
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

test("auth route works through Vercel handler when DB is connected", async () => {
  const handler = createVercelHandler({
    dbConnect: async () => mongoose.connection,
  })
  const { url, close } = await serveOnce(handler)
  try {
    // Missing X-ODE-CSRF header -> controlled 403
    const res = await fetch(`${url}/auth/refresh`, { method: "POST" })
    assert.equal(res.status, 403)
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
    // Initial connect: concurrent calls share one promise
    const [c1, c2] = await Promise.all([
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
    ])
    assert.strictEqual(c1, mongoose.connection)
    assert.strictEqual(c2, mongoose.connection)
    assert.equal(calls, 1)

    // Established connection is reused
    const c3 = await connectDB("mongodb://127.0.0.1:27017/test")
    assert.strictEqual(c3, mongoose.connection)
    assert.equal(calls, 1)

    // Simulate disconnect: readyState drops and 'disconnected' event fires
    state = 0
    mongoose.connection.emit("disconnected")
    assert.equal(global.__odeMongoConnectPromise, null)

    // Multiple simultaneous requests during reconnection share a single new connect attempt
    const [r1, r2, r3] = await Promise.all([
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
      connectDB("mongodb://127.0.0.1:27017/test"),
    ])
    assert.strictEqual(r1, mongoose.connection)
    assert.strictEqual(r2, mongoose.connection)
    assert.strictEqual(r3, mongoose.connection)
    assert.equal(calls, 2)

    // Resetting connection cache clears the cached promise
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
