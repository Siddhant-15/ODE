/**
 * Vercel Serverless Function entry point for the Online Document Editor REST API.
 *
 * Reuses the shared Express app from `src/server.js` (createApp) without:
 *   - calling server.listen()
 *   - initializing Socket.IO
 *   - initializing Redis pub/sub adapters
 *
 * Real-time collaboration (Socket.IO + Redis + Yjs) requires a persistent Node.js host;
 * see docs/VERCEL_DEPLOYMENT.md for the recommended dual-host architecture.
 */
const { createApp } = require("../src/server")
const connectDB = require("../src/config/db")
const log = require("../src/utils/logger")

let cachedApp = null

function getApp() {
  if (!cachedApp) {
    cachedApp = createApp()
  }
  return cachedApp
}

/**
 * Determine whether the request can be handled without opening a MongoDB connection.
 * - OPTIONS preflight requests are handled directly by the Express CORS middleware.
 * - /health is a pure liveness check with no dependency checks.
 */
function skipsDbConnection(req) {
  if (req.method === "OPTIONS") return true
  const url = String(req.url || "").split("?")[0]
  return url === "/health"
}

function createVercelHandler({ dbConnect = connectDB, appFactory = getApp } = {}) {
  return async function handler(req, res) {
    const app = appFactory()

    if (!skipsDbConnection(req)) {
      try {
        await dbConnect()
      } catch (err) {
        log.error("vercel.db_unavailable", { error: err })
        if (!res.headersSent) {
          res.statusCode = 503
          res.setHeader("Content-Type", "application/json")
          res.end(JSON.stringify({ message: "Service temporarily unavailable" }))
        }
        return
      }
    }

    return app(req, res)
  }
}

const handler = createVercelHandler()

module.exports = handler
module.exports.createVercelHandler = createVercelHandler
module.exports.getApp = getApp
