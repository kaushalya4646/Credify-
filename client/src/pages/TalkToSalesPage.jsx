import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'

const reasons = [
  'Dedicated account manager',
  'Custom pricing for your team size',
  'Priority support & onboarding',
  'ATS & API integration help',
]

export default function TalkToSalesPage() {
  const [submitted, setSubmitted] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', company: '', message: '' })
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const update = (field) => (e) => {
    setError('')
    setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSending(true)
    try {
      await api.post('/api/marketing-submissions', { type: 'sales', ...form })
      setSubmitted(true)
    } catch (err) {
      setError(err.message || 'Could not send your request. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#f6f8fb] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-6 py-16 w-full">
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-2xl p-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-3">Talk to our sales team</h1>
            <p className="text-gray-500 mb-8">
              Tell us about your hiring needs and we'll match you with the right plan and a dedicated account manager.
            </p>

            {submitted ? (
              <div className="py-10 text-center">
                <h2 className="text-lg font-semibold text-gray-900 mb-2">Thanks — we got it</h2>
                <p className="text-gray-500 text-sm">A member of our sales team will reach out shortly.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">FULL NAME</label>
                  <input required value={form.name} onChange={update('name')} aria-label="Full name" className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">WORK EMAIL</label>
                  <input type="email" required value={form.email} onChange={update('email')} aria-label="Work email" className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">COMPANY</label>
                  <input required value={form.company} onChange={update('company')} aria-label="Company" className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">WHAT ARE YOU HIRING FOR?</label>
                  <textarea
                    rows={3}
                    value={form.message}
                    onChange={update('message')}
                    aria-label="What are you hiring for?"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                  />
                </div>
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <button type="submit" disabled={sending} className="w-full py-3.5 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-60">
                  {sending ? 'Sending…' : 'Talk to sales'}
                </button>
              </form>
            )}
          </div>

          <div className="bg-[#0f172a] rounded-2xl p-8">
            <h2 className="text-white font-bold text-lg mb-6">Why teams choose Credify</h2>
            <ul className="space-y-4 mb-10">
              {reasons.map((r) => (
                <li key={r} className="flex items-start gap-3 text-slate-300 text-sm">
                  <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                  {r}
                </li>
              ))}
            </ul>
            <p className="text-slate-500 text-sm italic">
              "Our response time to new sales inquiries is under 4 business hours."
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}

function Navbar() {
  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-6 h-20 flex items-center justify-between">
        <Link to="/" className="text-2xl font-bold text-primary">Credify</Link>
        <div className="flex items-center gap-3">
          <Link to="/login" className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-gray-900">
            Log in
          </Link>
          <Link to="/register" className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark">
            Sign up
          </Link>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="bg-[#0f172a] text-slate-400 py-10 text-center text-sm">
      © 2026 Credify Technologies, Inc. All rights reserved.
    </footer>
  )
}