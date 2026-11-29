import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'

const MIN_PASSWORD_LENGTH = 8

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  // 'checking' -> 'ready' | 'invalid'; 'done' after a successful reset
  const [status, setStatus] = useState(token ? 'checking' : 'invalid')
  const [linkError, setLinkError] = useState(token ? '' : "This reset link isn't valid. Request a new one.")
  const [saving, setSaving] = useState(false)

  // Check the link as soon as the page opens, so an expired or used link
  // says so before the user types a new password.
  useEffect(() => {
    if (!token) return
    api
      .post('/api/auth/reset-password/check', { token })
      .then(() => setStatus('ready'))
      .catch((err) => {
        setLinkError(err.message || "This reset link isn't valid. Request a new one.")
        setStatus('invalid')
      })
  }, [token])

  async function handleSubmit(e) {
    e.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }
    if (password !== confirmPassword) {
      setError("Passwords don't match")
      return
    }
    setError('')
    setSaving(true)
    try {
      await api.post('/api/auth/reset-password', { token, newPassword: password })
      setStatus('done')
    } catch (err) {
      const message = err.message || 'Could not reset your password.'
      // The link expired or was used while the page was open.
      if (/reset link/i.test(message)) {
        setLinkError(message)
        setStatus('invalid')
      } else {
        setError(message)
      }
    } finally {
      setSaving(false)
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

        {status === 'checking' && (
          <p className="text-sm text-slate-500 text-center py-6">Checking your reset link…</p>
        )}

        {status === 'invalid' && (
          <div className="text-center">
            <h1 className="text-xl font-semibold text-slate-900 mb-2">Reset link not valid</h1>
            <p role="alert" className="text-sm text-red-600 mb-6">{linkError}</p>
            <Link to="/forgot-password" className="inline-block w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark">
              Request a new link
            </Link>
            <p className="text-sm text-slate-500 mt-6">
              <Link to="/login" className="text-primary font-medium">Back to login</Link>
            </p>
          </div>
        )}

        {status === 'done' && (
          <div className="text-center">
            <div className="w-12 h-12 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
              <span className="text-green-600 text-xl">✓</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900 mb-2">Password reset</h1>
            <p className="text-sm text-slate-500 mb-6">Your password has been changed. You can now log in with your new password.</p>
            <Link to="/login" className="inline-block w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark">
              Go to login
            </Link>
          </div>
        )}

        {status === 'ready' && (
        <>
        <h1 className="text-xl font-semibold text-slate-900 text-center mb-2">Set a new password</h1>
        <p className="text-sm text-slate-500 text-center mb-8">
          Choose a strong password you haven't used before.
        </p>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label className="text-sm font-semibold text-slate-900 block mb-2">New password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your new password"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-semibold text-slate-900 block mb-2">Confirm new password</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your new password"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark disabled:opacity-60"
          >
            {saving ? 'Resetting…' : 'Reset password'}
          </button>
        </form>
        </>
        )}
      </div>
    </div>
  )
}