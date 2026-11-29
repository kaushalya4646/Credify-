import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client'

const openings = [
  { title: 'Senior Backend Engineer', meta: 'Colombo · Full-time · Engineering' },
  { title: 'Product Designer', meta: 'Remote · Full-time · Design' },
  { title: 'Talent Partnerships Lead', meta: 'Colombo · Full-time · Sales' },
  { title: 'QA Engineer, Assessments', meta: 'Colombo · Full-time · Engineering' },
]

const perks = ['Remote-friendly', 'Health benefits', 'Learning budget', 'Equity options']

export default function CareersPage() {
  const [applyingFor, setApplyingFor] = useState(null) // opening title, or null

  return (
    <div className="min-h-screen bg-[#f6f8fb] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 w-full">
        <div className="text-center mb-12">
          <h1 className="text-3xl font-bold text-gray-900">Join the Credify team</h1>
          <p className="text-gray-500 mt-3">Help us build the future of skill-based hiring.</p>
        </div>

        <div className="grid lg:grid-cols-[1fr_240px] gap-8">
          <div className="space-y-4">
            {openings.map((job) => (
              <div
                key={job.title}
                className="bg-white rounded-2xl border border-slate-200 p-6 flex items-center justify-between"
              >
                <div>
                  <h3 className="font-semibold text-gray-900">{job.title}</h3>
                  <p className="text-xs text-gray-500 mt-1">{job.meta}</p>
                </div>
                <button
                  onClick={() => setApplyingFor(job.title)}
                  className="px-5 py-2 rounded-lg bg-primary/10 text-primary text-sm font-semibold hover:bg-primary/20"
                >
                  Apply
                </button>
              </div>
            ))}
          </div>

          <aside className="bg-white rounded-2xl border border-slate-200 p-6 h-fit">
            <p className="text-xs font-semibold text-gray-500 mb-3">WHY CREDIFY</p>
            <ul className="space-y-3 text-sm text-gray-600">
              {perks.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </aside>
        </div>
      </main>

      <Footer />

      {applyingFor && <ApplyModal jobTitle={applyingFor} onClose={() => setApplyingFor(null)} />}
    </div>
  )
}

// Application for one opening; sent as a "careers" submission with that opening's title.
function ApplyModal({ jobTitle, onClose }) {
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const update = (field) => (e) => {
    setError('')
    setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSending(true)
    try {
      await api.post('/api/marketing-submissions', { type: 'careers', jobTitle, ...form })
      setSent(true)
    } catch (err) {
      setError(err.message || 'Could not send your application. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4" onClick={onClose}>
      <div role="dialog" aria-label={`Apply for ${jobTitle}`} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs font-semibold text-gray-500">APPLY FOR</p>
            <h2 className="text-lg font-semibold text-gray-900">{jobTitle}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        {sent ? (
          <div className="py-6 text-center">
            <h3 className="font-semibold text-gray-900 mb-2">Application sent</h3>
            <p className="text-sm text-gray-500 mb-5">Thanks for applying. Our team will be in touch by email.</p>
            <button onClick={onClose} className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark">Done</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Full name</label>
              <input required value={form.name} onChange={update('name')} aria-label="Full name" className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Email</label>
              <input type="email" required value={form.email} onChange={update('email')} aria-label="Email" className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Why you? <span className="font-normal text-gray-400">(optional)</span></label>
              <textarea rows={4} value={form.message} onChange={update('message')} aria-label="Message" placeholder="A few lines about you, or a link to your portfolio or CV" className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
            </div>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <button type="submit" disabled={sending} className="w-full py-3 rounded-xl bg-primary text-white font-semibold hover:bg-primary-dark disabled:opacity-60">
              {sending ? 'Sending…' : 'Send application'}
            </button>
          </form>
        )}
      </div>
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