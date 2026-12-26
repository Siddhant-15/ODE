import { useCallback, useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { FileText, ShieldCheck, Users, History } from "lucide-react"
import { useAuth } from "./AuthContext"
import styles from "./styles/LoginPage.module.css"

const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "http://localhost:3000"

/**
 * Renders the Google Sign-In button. The Google script loads asynchronously,
 * so wait for it instead of assuming it is ready on first render.
 */
function useGoogleButton(containerRef, onCredential) {
  const handler = useRef(onCredential)
  handler.current = onCredential
  const [state, setState] = useState(GOOGLE_CLIENT_ID ? "loading" : "unconfigured")
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    if (!GOOGLE_CLIENT_ID) return
    setState("loading")
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return
    let cancelled = false
    let blockedTimer = null
    let tries = 0
    const setup = async () => {
      let nonce = ""
      try {
        const r = await fetch(`${API_BASE_URL}/auth/nonce`, { method: "POST" })
        if (!r.ok) throw new Error("Nonce request failed")
        const data = await r.json()
        if (typeof data?.nonce !== "string" || !data.nonce.trim()) {
          throw new Error("Invalid nonce response")
        }
        nonce = data.nonce.trim()
      } catch (_) {
        if (!cancelled) setState("nonce_failed")
        return
      }

      if (cancelled || !containerRef.current || !window.google || !window.google.accounts) return

      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce,
        callback: (response) => response.credential && Promise.resolve(handler.current(response.credential)).finally(() => setup()), // a nonce is single-use: get a fresh one
      })

      window.google.accounts.id.renderButton(containerRef.current, {
        type: "standard",
        theme: "filled_black",
        size: "large",
        shape: "rectangular",
        text: "continue_with",
        width: 280,
      })
      setState("ready")
      if (blockedTimer) clearTimeout(blockedTimer)
      blockedTimer = setTimeout(() => {
        if (!cancelled && containerRef.current && containerRef.current.children.length === 0) {
          setState("blocked")
        }
      }, 1500)
    }

    const timer = setInterval(() => {
      tries += 1
      if (window.google && window.google.accounts && containerRef.current) {
        clearInterval(timer)
        setup()
      } else if (tries > 100) {
        clearInterval(timer)
        if (!cancelled) setState("failed")
      }
    }, 100)
    return () => {
      cancelled = true
      clearInterval(timer)
      if (blockedTimer) clearTimeout(blockedTimer)
    }
  }, [containerRef, attempt])

  return { state, retry }
}

export default function LoginPage() {
  const { loginWithGoogleIdToken, user } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (user) navigate("/", { replace: true })
  }, [user, navigate])

  const { state, retry } = useGoogleButton(buttonRef, async (credential) => {
    try {
      setSubmitting(true)
      setError("")
      await loginWithGoogleIdToken(credential)
      navigate("/", { replace: true })
    } catch (e) {
      setError(e.message)
    } finally {
      setSubmitting(false)
    }
  })

  return (
    <div className={styles.page}>
      <main className={styles.card}>
        <span className={styles.logo}>
          <FileText size={26} strokeWidth={2} />
        </span>
        <h1>Welcome to Docs</h1>
        <p className={styles.sub}>Write, review and ship documents together, in real time.</p>

        <div className={styles.buttonSlot}>
          {state === "loading" && <div className="spinner" aria-label="Loading sign-in" />}
          <div ref={buttonRef} className={styles.google} hidden={state !== "ready"} />
          {state === "nonce_failed" && (
            <div className={styles.notice} role="alert">
              Couldn’t prepare secure sign-in right now.{" "}
              <button type="button" className={styles.link} onClick={retry}>
                Try again
              </button>
              .
            </div>
          )}
          {state === "failed" && (
            <div className={styles.notice} role="alert">
              Google sign-in couldn’t load. Check your connection or ad blocker, then{" "}
              <button type="button" className={styles.link} onClick={() => window.location.reload()}>
                reload
              </button>
              .
            </div>
          )}
          {state === "blocked" && (
            <div className={styles.notice} role="alert">
              Google sign-in button could not render.
              <ul style={{ margin: "6px 0 0 16px", padding: 0, textAlign: "left", fontSize: "12px", lineHeight: "1.4" }}>
                <li>Disable AdBlocker or Brave Shields for localhost</li>
                <li>Add <code>{window.location.origin}</code> to Google Cloud Console <b>Authorized JavaScript origins</b></li>
              </ul>
            </div>
          )}
          {state === "unconfigured" && (
            <div className={styles.notice} role="alert">
              Sign-in isn’t configured. Set <code>REACT_APP_GOOGLE_CLIENT_ID</code> in <code>frontend/.env</code>.
            </div>
          )}
        </div>

        {submitting && <div className={styles.status} role="status">Signing you in…</div>}
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}

        <ul className={styles.features} aria-label="Highlights">
          <li>
            <Users size={14} /> Live collaboration with presence
          </li>
          <li>
            <History size={14} /> Autosave that never loses a word
          </li>
          <li>
            <ShieldCheck size={14} /> Private by default, shared by invitation
          </li>
        </ul>
      </main>
    </div>
  )
}
