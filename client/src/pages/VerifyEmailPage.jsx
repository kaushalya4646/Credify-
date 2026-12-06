import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'

// Opened from the link in the registration email: /verify-email?token=...
export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  // 'checking' -> 'done' | 'invalid'
  const [status, setStatus] = useState(token ? 'checking' : 'invalid')
  const [message, setMessage] = useState(token ? '' : "This verification link isn't valid. Log in to request a new one.")
  const [reason, setReason] = useState('')
  // A link can only be used once, so make sure it's only sent once (React runs
  // effects twice in development).
  const sent = useRef(false)

  useEffect(() => {
    if (!token || sent.current) return
    sent.current = true
    api
      .post('/api/auth/verify-email', { token })
      .then((result) => {
        setMessage(result.message || 'Your email address is verified. You can now log in.')
        setStatus('done')
      })
      .catch((err) => {
        setMessage(err.message || "This verification link isn't valid. Log in to request a new one.")
        setReason(err.data?.reason || '')
        setStatus('invalid')
      })
  }, [token])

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

        {status === 'checking' && (
          <p className="text-sm text-slate-500 text-center py-6">Verifying your email address…</p>
        )}

        {status === 'done' && (
          <div className="text-center" data-testid="verify-email-done">
            <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
              <span className="text-green-600 text-xl">✓</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900 mb-2">Email verified</h1>
            <p role="status" className="text-sm text-slate-500 mb-6">{message}</p>
            <Link to="/login" className="inline-block w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark">
              Go to login
            </Link>
          </div>
        )}

        {status === 'invalid' && (
          <div className="text-center" data-testid="verify-email-invalid">
            <h1 className="text-xl font-semibold text-slate-900 mb-2">
              {reason === 'used' ? 'Link already used' : 'Verification link not valid'}
            </h1>
            <p role="alert" className="text-sm text-red-600 mb-6">{message}</p>
            <Link to="/login" className="inline-block w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark">
              Go to login
            </Link>
            {reason !== 'used' && (
              <p className="text-sm text-slate-500 mt-6">
                Logging in with an unverified account lets you send a new verification email.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
