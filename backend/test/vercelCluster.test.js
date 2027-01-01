process.env.LOG_LEVEL = "silent"
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-for-vercel-cluster-tests"
process.env.CLIENT_ORIGIN = "https://frontend-ten-taupe-51.vercel.app,http://localhost:3001"

const test = require("node:test")
const assert = require("node:assert/strict")
const http = require("node:http")
const net = require("node:net")

const collaborationSocket = require("../src/sockets/collaborationSocket")
const { createVercelServer } = require("../api/index.js")

function serveOnce(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address()
      resolve({
        port,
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

test("non-clustered local Socket.IO does not register cluster handlers", async () => {
  const server = http.createServer()
  const io = collaborationSocket(server)
  try {
    assert.equal(io.listenerCount("ode:revalidate"), 0)
    assert.equal(io.listenerCount("ode:close"), 0)
    assert.equal(io.listenerCount("ode:logout"), 0)
  } finally {
    await io.close()
  }
})

test("enableCluster() attaches adapter after Socket.IO creation and is idempotent", async () => {
  const server = http.createServer()
  const io = collaborationSocket(server)
  try {
    // Initially unclustered
    assert.equal(io.listenerCount("ode:revalidate"), 0)
    assert.equal(io.listenerCount("ode:close"), 0)
    assert.equal(io.listenerCount("ode:logout"), 0)

    // Attach after creation (repeated calls must stay idempotent)
    io.enableCluster()
    io.enableCluster()
    io.enableCluster()

    assert.equal(io.listenerCount("ode:revalidate"), 1)
    assert.equal(io.listenerCount("ode:close"), 1)
    assert.equal(io.listenerCount("ode:logout"), 1)
  } finally {
    await io.close()
  }
})

test("Redis initialization failure resets state and retries cleanly on the next request", async () => {
  let dbCalls = 0
  let redisAttempts = 0
  const { server } = createVercelServer({
    dbConnect: async () => {
      dbCalls += 1
    },
    initCoordination: async () => {
      redisAttempts += 1
      if (redisAttempts === 1) throw new Error("temporary redis outage")
      return { enabled: false }
    },
    requireRedis: false,
  })
  const { url, close } = await serveOnce(server)
  try {
    // First attempt fails -> 503
    const first = await fetch(`${url}/auth/refresh`, { method: "POST" })
    assert.equal(first.status, 503)
    assert.equal(redisAttempts, 1)

    // Second attempt retries and succeeds -> reaches route (403 missing CSRF)
    const second = await fetch(`${url}/auth/refresh`, { method: "POST" })
    assert.equal(second.status, 403)
    assert.equal(redisAttempts, 2)
    assert.equal(dbCalls, 2)
  } finally {
    await close()
  }
})

test("WebSocket upgrade is rejected with 503 when Redis initialization fails", async () => {
  const { server } = createVercelServer({
    dbConnect: async () => {},
    initCoordination: async () => {
      throw new Error("redis down")
    },
    requireRedis: false,
  })
  const { port, close } = await serveOnce(server)
  try {
    const response = await new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: "127.0.0.1", port }, () => {
        sock.write(
          "GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\n" +
            `Host: 127.0.0.1:${port}\r\n` +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n" +
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
      })
      let data = ""
      sock.on("data", (chunk) => {
        data += chunk.toString()
      })
      sock.on("end", () => resolve(data))
      sock.on("error", reject)
    })
    assert.match(response, /503 Service Unavailable/)
  } finally {
    await close()
  }
})

test("WebSocket upgrade succeeds after initialization succeeds", async () => {
  let initCalls = 0
  const { server } = createVercelServer({
    dbConnect: async () => {
      initCalls += 1
    },
    initCoordination: async () => ({ enabled: false }),
    requireRedis: false,
  })
  const { port, close } = await serveOnce(server)
  try {
    const response = await new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: "127.0.0.1", port }, () => {
        sock.write(
          "GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\n" +
            `Host: 127.0.0.1:${port}\r\n` +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n" +
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
      })
      let data = ""
      sock.on("data", (chunk) => {
        data += chunk.toString()
        if (data.includes("\r\n\r\n")) {
          sock.destroy()
          resolve(data)
        }
      })
      sock.on("error", reject)
    })
    assert.match(response, /101 Switching Protocols/)
    assert.equal(initCalls, 1)
  } finally {
    await close()
  }
})

test("/auth/nonce and /auth/refresh return bounded 503 when Redis is unavailable and recover after retry", async () => {
  let redisAttempts = 0
  const { server } = createVercelServer({
    dbConnect: async () => {},
    initCoordination: async () => {
      redisAttempts += 1
      if (redisAttempts <= 2) throw new Error("Redis (standalone) not reachable within 10000 ms")
      return { enabled: false }
    },
    requireRedis: false,
  })
  const { url, close } = await serveOnce(server)
  try {
    const nonceRes = await fetch(`${url}/auth/nonce`, { method: "POST" })
    assert.equal(nonceRes.status, 503)
    const nonceBody = await nonceRes.json()
    assert.deepEqual(nonceBody, { message: "Service temporarily unavailable" })

    const refreshRes = await fetch(`${url}/auth/refresh`, { method: "POST" })
    assert.equal(refreshRes.status, 503)
    const refreshBody = await refreshRes.json()
    assert.deepEqual(refreshBody, { message: "Service temporarily unavailable" })

    // Third request retries and succeeds through ensureReady() (hits CSRF 403 guard instead of hanging)
    const recovered = await fetch(`${url}/auth/refresh`, { method: "POST" })
    assert.equal(recovered.status, 403)
    assert.equal(redisAttempts, 3)

    // GET /auth/nonce does not exist: returns prompt 404 once initialized
    const getNonce = await fetch(`${url}/auth/nonce`, { method: "GET" })
    assert.equal(getNonce.status, 404)
  } finally {
    await close()
  }
})
