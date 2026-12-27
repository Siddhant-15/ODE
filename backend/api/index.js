/**
 * Vercel Function entry point (Fluid Compute + WebSockets GA).
 *
 * Exports a single shared Node.js `http.Server` created by `createHttpServer()`
 * from `src/server.js` with Express REST routes and Socket.IO attached to the
 * same server instance, preserving `req.app.get("io")`.
 *
 * MongoDB and Redis (pub/sub + distributed locks + Socket.IO Redis adapter)
 * are initialized lazily once per warm instance with a deduplicated promise.
 * Never calls `server.listen()` inside a Vercel Function.
 */
const { createHttpServer } = require("../src/server")
const connectDB = require("../src/config/db")
const coordination = require("../src/services/coordination")
const log = require("../src/utils/logger")

/**
 * Determine whether a request can be handled without opening MongoDB/Redis.
 * - OPTIONS preflight requests are handled directly by Express CORS middleware.
 * - /health is a pure liveness check with no dependency checks.
 */
function skipsDependencies(req) {
  if (req.method === "OPTIONS") return true
  const url = String(req.url || "").split("?")[0]
  return url === "/health"
}

function isRedisConfigured(env = process.env) {
  return Boolean((env.REDIS_URL && env.REDIS_URL.trim()) || (env.REDIS_SENTINELS && env.REDIS_SENTINELS.trim()))
}

function createVercelServer({
  dbConnect = connectDB,
  initCoordination = () => coordination.init(),
  requireRedis = process.env.NODE_ENV === "production",
  env = process.env,
} = {}) {
  const { app, server, io } = createHttpServer()

  let readyPromise = null
  let adapterAttached = false

  function ensureReady() {
    if (readyPromise) return readyPromise

    readyPromise = (async () => {
      if (requireRedis && !isRedisConfigured(env)) {
        throw new Error("Redis is required in production for multi-instance Socket.IO and coordination")
      }

      await dbConnect()

      const redis = await initCoordination()
      if (redis && redis.enabled && !adapterAttached) {
        const { createAdapter } = require("@socket.io/redis-adapter")
        const adapter = createAdapter(redis.pub, redis.sub, {
          requestsTimeout: Number(env.CLUSTER_ACK_TIMEOUT_MS || 5000),
        })
        if (typeof io.enableCluster === "function") io.enableCluster(adapter)
        else io.adapter(adapter)
        adapterAttached = true

        if (redis.sub && typeof redis.sub.on === "function") {
          redis.sub.on("ready", () => {
            const delay = Number(env.RESYNC_DELAY_MS || 500)
            const t = setTimeout(() => io.resyncLocalClients && io.resyncLocalClients(), delay)
            if (t.unref) t.unref()
          })
        }
      }
    })().catch((err) => {
      // Clear failed promise so subsequent requests can retry safely.
      readyPromise = null
      throw err
    })

    return readyPromise
  }

  // Wrap existing HTTP request listeners (Express + Socket.IO polling) so
  // non-health, non-OPTIONS requests wait for shared MongoDB/Redis initialization.
  const existingListeners = server.listeners("request").slice()
  server.removeAllListeners("request")
  server.on("request", async (req, res) => {
    if (!skipsDependencies(req)) {
      try {
        await ensureReady()
      } catch (err) {
        log.error("vercel.init_unavailable", { error: err })
        if (!res.headersSent) {
          res.statusCode = 503
          res.setHeader("Content-Type", "application/json")
          res.end(JSON.stringify({ message: "Service temporarily unavailable" }))
        }
        return
      }
    }
    for (const listener of existingListeners) {
      listener.call(server, req, res)
    }
  })

  // Ensure WebSocket upgrade requests also trigger lazy initialization.
  const existingUpgradeListeners = server.listeners("upgrade").slice()
  server.removeAllListeners("upgrade")
  server.on("upgrade", async (req, socket, head) => {
    try {
      await ensureReady()
    } catch (err) {
      log.error("vercel.ws_init_unavailable", { error: err })
      try {
        socket.write("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n")
      } finally {
        socket.destroy()
      }
      return
    }
    for (const listener of existingUpgradeListeners) {
      listener.call(server, req, socket, head)
    }
  })

  return { app, server, io, ensureReady }
}

const instance = createVercelServer()
const server = instance.server
server.app = instance.app
server.io = instance.io
server.ensureReady = instance.ensureReady
server.createVercelServer = createVercelServer

module.exports = server
