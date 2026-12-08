// src/pages/TwoFactorVerificationPage.jsx
import { useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'

// Login hands the pending sign-in over in navigation state; it's also kept in
// sessionStorage so a refresh of this page doesn't lose it.
export const PENDING_2FA_KEY = 'credify_pending_2fa'
const DASHBOARD_BY_ROLE = {
  CANDIDATE: '/candidate/dashboard',
  RECRUITER: '/recruiter/dashboard',
  ADMIN: '/admin/dashboard',
}

function readPending(state) {
  if (state?.pendingToken) return state
  try {
    return JSON.parse(sessionStorage.getItem(PENDING_2FA_KEY) || 'null')
  } catch {
    return null
  }
}

function formatRemaining(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export default function TwoFactorVerificationPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { login } = useAuth()
  const [pending, setPending] = useState(() => readPending(location.state))
  const [code, setCode] = useState(['', '', '', '', '', ''])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [now, setNow] = useState(Date.now())
  const inputRefs = useRef([])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const remaining = pending ? new Date(pending.expiresAt).getTime() - now : 0
  const expired = Boolean(pending) && remaining <= 0

  function handleChange(index, value) {
    if (!/^\d?$/.test(value)) return
    setError('')
    const next = [...code]
    next[index] = value
    setCode(next)
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  function handleKeyDown(index, e) {
    if (e.key === 'Backspace' && !code[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  // Pasting the whole code into any box fills all six.
  function handlePaste(e) {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (digits.length !== 6) return
    e.preventDefault()
    setError('')
    setCode(digits.split(''))
    inputRefs.current[5]?.focus()
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const entered = code.join('')
    if (entered.length !== 6) return setError('Enter all 6 digits of the code.')
    setVerifying(true)
    setError('')
    setNotice('')
    try {
      const result = await api.post('/api/auth/verify-2fa', { pendingToken: pending.pendingToken, code: entered })
      sessionStorage.removeItem(PENDING_2FA_KEY)
      login(result)
      navigate(DASHBOARD_BY_ROLE[result.user.role] || '/', { replace: true })
    } catch (err) {
      if (err.code === 'PLATFORM_DISABLED') {
        sessionStorage.removeItem(PENDING_2FA_KEY)
        navigate('/maintenance', { replace: true }) // maintenance started meanwhile
        return
      }
      setError(err.message || 'Could not verify your code.')
      setCode(['', '', '', '', '', ''])
      inputRefs.current[0]?.focus()
    } finally {
      setVerifying(false)
    }
  }

  async function handleResend() {
    setResending(true)
    setError('')
    setNotice('')
    try {
      const result = await api.post('/api/auth/resend-2fa', { pendingToken: pending.pendingToken })
      const next = { ...pending, email: result.email, expiresAt: result.expiresAt }
      setPending(next)
      sessionStorage.setItem(PENDING_2FA_KEY, JSON.stringify(next))
      setCode(['', '', '', '', '', ''])
      setNotice(result.message || "We've sent you a new code.")
      inputRefs.current[0]?.focus()
    } catch (err) {
      setError(err.message || 'Could not send a new code.')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-10 max-w-md w-full">
        <div className="flex items-center gap-3 justify-center mb-8">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
              <path d="M9 12l2.2 2.2L15.5 10" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-2xl font-bold text-primary">Credify</span>
        </div>

        {!pending ? (
          <div className="text-center">
            <h1 className="text-xl font-semibold text-slate-900 mb-2">Sign in again</h1>
            <p className="text-sm text-slate-500 mb-6">This verification step has expired or wasn't started from the login page.</p>
            <Link to="/login" className="inline-block w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark">
              Back to login
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-slate-900 text-center mb-2">Verify it's you</h1>
            <p className="text-sm text-slate-500 text-center mb-1">Enter the 6-digit code we sent to</p>
            <p data-testid="masked-email" className="text-sm font-semibold text-slate-900 text-center mb-6">{pending.email}</p>

            <form onSubmit={handleSubmit} noValidate>
              <div className="flex justify-center gap-2 mb-2">
                {code.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => (inputRefs.current[i] = el)}
                    value={digit}
                    onChange={(e) => handleChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    onPaste={handlePaste}
                    maxLength={1}
                    inputMode="numeric"
                    autoComplete={i === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Digit ${i + 1}`}
                    className="w-12 h-14 text-center text-xl font-semibold rounded-xl border border-slate-300 focus:border-primary focus:outline-none"
                  />
                ))}
              </div>
              <p data-testid="countdown" className={`text-xs text-right mb-6 ${expired ? 'text-red-600' : 'text-slate-500'}`}>
                {expired ? 'Code expired. Request a new one below.' : `Code expires in ${formatRemaining(remaining)}`}
              </p>

              {error && <p role="alert" className="mb-4 text-sm text-red-600 text-center">{error}</p>}
              {notice && <p role="status" className="mb-4 text-sm text-green-700 text-center">{notice}</p>}

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark disabled:opacity-60"
              >
                {verifying ? 'Verifying…' : 'Verify and continue'}
              </button>
            </form>

            <p className="text-sm text-center text-slate-500 mt-6">
              Didn't get a code?{' '}
              <button type="button" onClick={handleResend} disabled={resending} className="text-primary font-medium disabled:opacity-60">
                {resending ? 'Sending…' : 'Resend code'}
              </button>
            </p>
            <p className="text-xs text-center mt-3">
              <Link to="/login" className="text-slate-500 hover:text-primary">Back to login</Link>
            </p>
          </>
        )}
      </div>
    </div>
  )
}
