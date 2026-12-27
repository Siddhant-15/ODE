const { describe, it } = require("node:test")
const assert = require("node:assert/strict")
const { assertSafeDatabaseUri } = require("../src/config/db")

describe("assertSafeDatabaseUri", () => {
  it("allows localhost MongoDB in development", () => {
    assert.doesNotThrow(() => {
      assertSafeDatabaseUri("mongodb://localhost:27017/ode-dev", { NODE_ENV: "development" })
    })
  })

  it("allows 127.0.0.1 MongoDB in development", () => {
    assert.doesNotThrow(() => {
      assertSafeDatabaseUri("mongodb://127.0.0.1:27017/ode-dev", { NODE_ENV: "development" })
    })
  })

  it("rejects remote mongodb+srv URI by default in development", () => {
    assert.throws(
      () => assertSafeDatabaseUri("mongodb+srv://alice:supersecret@cluster0.example.mongodb.net/prod", { NODE_ENV: "development" }),
      /non-local MongoDB database in development mode/
    )
  })

  it("rejects remote mongodb URI by default in development", () => {
    assert.throws(
      () => assertSafeDatabaseUri("mongodb://alice:supersecret@db.example.com:27017/prod", { NODE_ENV: "development" }),
      /non-local MongoDB database in development mode/
    )
  })

  it("does not expose URI, hostname, or credentials in error messages", () => {
    const uri = "mongodb+srv://alice:s3cr3tPassw0rd!@prod-cluster.example.mongodb.net/prodDb"
    try {
      assertSafeDatabaseUri(uri, { NODE_ENV: "development" })
      assert.fail("Expected assertSafeDatabaseUri to throw")
    } catch (err) {
      assert.equal(err.message.includes("alice"), false)
      assert.equal(err.message.includes("s3cr3tPassw0rd"), false)
      assert.equal(err.message.includes("prod-cluster"), false)
      assert.equal(err.message.includes("prodDb"), false)
      assert.equal(err.message.includes("mongodb+srv"), false)
    }
  })

  it("allows remote development database when ALLOW_REMOTE_DEV_DB=1", () => {
    assert.doesNotThrow(() => {
      assertSafeDatabaseUri("mongodb+srv://devuser:devpass@dev-cluster.example.mongodb.net/devdb", {
        NODE_ENV: "development",
        ALLOW_REMOTE_DEV_DB: "1",
      })
    })
  })

  it("preserves production configuration without restriction", () => {
    assert.doesNotThrow(() => {
      assertSafeDatabaseUri("mongodb+srv://produser:prodpass@prod-cluster.example.mongodb.net/proddb", {
        NODE_ENV: "production",
      })
    })
  })
})
