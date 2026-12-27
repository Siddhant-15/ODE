const mongoose = require("mongoose")
const log = require("../utils/logger")

/**
 * Connection options that make "saved" mean "survives the loss of the primary".
 * The write concern is requested EXPLICITLY (w:"majority", journaled) instead of inheriting the cluster's default,
 * which an operator can weaken (setDefaultRWConcern / w=1 in a connection string). A weaker value can be chosen on
 * purpose with MONGO_WRITE_CONCERN (a number), and is logged as a warning at startup.
 *
 * Reads use readConcern "majority": the collaboration log is only trusted once it is majority-committed. With the
 * default "local" a re-sent update could be acknowledged as a duplicate of a row that exists on the primary alone
 * (written by an instance that then crashed) and be lost with that primary. See PHASE_5B_VERIFICATION.md.
 */
function connectionOptions(env = process.env) {
  const raw = env.MONGO_WRITE_CONCERN
  const w = raw === undefined || raw === "" || raw === "majority" ? "majority" : Number(raw)
  const opts = { w, journal: true, readConcernLevel: "majority" }
  if (env.MONGO_WTIMEOUT_MS) opts.wtimeoutMS = Number(env.MONGO_WTIMEOUT_MS)
  if (env.MONGO_SERVER_SELECTION_MS) opts.serverSelectionTimeoutMS = Number(env.MONGO_SERVER_SELECTION_MS)
  return opts
}

// Reuse the active connection or in-flight connection promise across warm serverless invocations
// and prevent concurrent connection storms. Never terminate the process from this module.
const cacheKey = "__odeMongoConnectPromise"
const listenersKey = "__odeMongoListenersAttached"

function attachConnectionListeners() {
  if (global[listenersKey]) return
  global[listenersKey] = true

  const conn = mongoose.connection
  if (typeof conn.on !== "function") return

  conn.on("connected", () => {
    log.info("mongo.event_connected", { readyState: conn.readyState })
  })

  conn.on("disconnected", () => {
    // Clear any stale resolved promise so the next request triggers a fresh reconnect.
    global[cacheKey] = null
    log.warn("mongo.event_disconnected", { readyState: conn.readyState })
  })

  conn.on("error", (err) => {
    log.error("mongo.connection_error", { error: err })
  })
}

const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1"])

function extractMongoHosts(uri) {
  const withoutScheme = String(uri).replace(/^mongodb(\+srv)?:\/\//i, "")
  const authority = withoutScheme.split(/[/?#]/, 1)[0] || ""
  const hostPart = authority.includes("@") ? authority.slice(authority.lastIndexOf("@") + 1) : authority
  if (!hostPart) return []
  return hostPart
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .map((entry) => {
      if (entry.startsWith("[")) {
        const end = entry.indexOf("]")
        return end > 0 ? entry.slice(1, end) : entry
      }
      return entry.split(":", 1)[0]
    })
}

/**
 * In development mode, refuse to connect to a non-local MongoDB URI unless
 * ALLOW_REMOTE_DEV_DB=1 (or "true") is explicitly set. Never includes the URI
 * or credentials in thrown errors.
 */
function assertSafeDatabaseUri(uri, env = process.env) {
  if (String(env.NODE_ENV).toLowerCase() !== "development") return
  const allowRemote = env.ALLOW_REMOTE_DEV_DB === "1" || String(env.ALLOW_REMOTE_DEV_DB).toLowerCase() === "true"
  if (allowRemote) return

  const isSrv = /^mongodb\+srv:\/\//i.test(String(uri))
  const hosts = extractMongoHosts(uri)
  const allLocal = !isSrv && hosts.length > 0 && hosts.every((h) => LOCAL_DEV_HOSTS.has(h))
  if (!allLocal) {
    throw new Error(
      "Refusing to connect to a non-local MongoDB database in development mode. " +
        "Use localhost or 127.0.0.1, or set ALLOW_REMOTE_DEV_DB=1 to explicitly permit a remote development database."
    )
  }
}

const connectDB = async (uri = process.env.MONGO_URI) => {
  if (!uri || typeof uri !== "string") {
    throw new Error("MONGO_URI is not configured")
  }

  assertSafeDatabaseUri(uri, process.env)

  attachConnectionListeners()

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection
  }
  if (global[cacheKey]) {
    return global[cacheKey]
  }

  const opts = connectionOptions()
  if (opts.w !== "majority") {
    log.warn("mongo.weak_write_concern", { w: opts.w, note: "acknowledged writes may be lost in a failover" })
  }

  const promise = mongoose
    .connect(uri, opts)
    .then((m) => {
      const conn = m && m.connection ? m.connection : mongoose.connection
      if (conn.readyState !== 1) {
        global[cacheKey] = null
      }
      log.info("mongo.connected", { w: opts.w, journal: true, readConcern: opts.readConcernLevel })
      return conn
    })
    .catch((err) => {
      // Clear the cached promise so subsequent requests can retry safely.
      global[cacheKey] = null
      log.error("mongo.connect_failed", { error: err })
      throw err
    })

  global[cacheKey] = promise
  return promise
}

function resetConnectionCache() {
  global[cacheKey] = null
}

module.exports = connectDB
module.exports.connectionOptions = connectionOptions
module.exports.resetConnectionCache = resetConnectionCache
module.exports.assertSafeDatabaseUri = assertSafeDatabaseUri
