import { useState } from 'react'
import { api } from '../api/client'

const emailPattern = /^\S+@\S+\.\S+$/

// "Resend verification email" and "Wrong email address? Change it", for an
// account whose email isn't verified yet. Used on the "check your email" screen
// after registering and on the login page when sign-in is refused for this reason.
// pendingToken comes from POST /api/auth/register or the refused login.
// onEmailChange(email) runs when the address was corrected.
export default function VerifyEmailPanel({ email, pendingToken, onEmailChange }) {
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [newEmail, setNewEmail] = useState(email)

  async function resend(e, address) {
    e?.preventDefault()
    setNotice('')
    setError('')
    if (address !== undefined && !emailPattern.test(address.trim())) {
      setError('Please enter a valid email address.')
      return
    }
    setSending(true)
    try {
      const body = { pendingToken }
      if (address !== undefined) body.email = address.trim()
      const result = await api.post('/api/auth/resend-verification', body)
      if (result.email && result.email !== email) onEmailChange?.(result.email)
      setEditing(false)
      setNotice(result.message || "We've sent you a new verification link.")
    } catch (err) {
      // A failed send after a correction still saved the new address.
      if (err.data?.email && err.data.email !== email) onEmailChange?.(err.data.email)
      setError(err.message || 'Could not send a new verification email.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div data-testid="verify-email-panel" className="space-y-3 text-sm">
      {notice && <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-green-700">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">{error}</p>}

      {editing ? (
        <form onSubmit={(e) => resend(e, newEmail)} noValidate className="space-y-2">
          <label htmlFor="verify-new-email" className="block text-[13px] font-semibold text-gray-900">
            Correct email address
          </label>
          <input
            id="verify-new-email"
            type="email"
            autoComplete="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            className="block h-11 w-full rounded-lg border border-gray-300 bg-white px-4 text-sm text-gray-900 outline-none focus:border-primary focus:ring-2 focus:ring-blue-100"
          />
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={sending}
              className="h-10 flex-1 rounded-lg bg-primary font-semibold text-white hover:bg-primary-dark disabled:opacity-60"
            >
              {sending ? 'Sending…' : 'Update and resend'}
            </button>
            <button
              type="button"
              onClick={() => { setEditing(false); setError(''); setNewEmail(email) }}
              className="h-10 rounded-lg border border-gray-300 px-4 font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={(e) => resend(e)}
            disabled={sending}
            className="h-11 w-full rounded-lg border border-primary font-semibold text-primary hover:bg-blue-50 disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Resend verification email'}
          </button>
          <p className="text-center text-gray-500">
            Wrong email address?{' '}
            <button
              type="button"
              onClick={() => { setEditing(true); setNotice(''); setError(''); setNewEmail(email) }}
              className="font-semibold text-primary hover:underline"
            >
              Change it
            </button>
          </p>
        </div>
      )}
    </div>
  )
}
