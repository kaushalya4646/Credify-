// src/pages/AssessmentInstructionsPage.jsx
import { useEffect, useState } from 'react'
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom'
import LogoutLink from "../components/LogoutLink";
import HeaderMenus from "../components/HeaderMenus";
import { api } from "../api/client";
import HomeLink from "../components/HomeLink";

const navItems = [
  { label: 'Dashboard', path: '/candidate/dashboard' },
  { label: 'Career Role', path: '/candidate/career-role' },
  { label: 'Assessments', path: '/candidate/assessments' },
  { label: 'Skill Gaps', path: '/candidate/skill-gaps' },
  { label: 'Browse Jobs', path: '/candidate/jobs' },
  { label: 'My Profile', path: '/candidate/profile' },
]

function CandidateSidebar() {
  const location = useLocation()
  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-white border-r border-slate-200 flex flex-col">
      <HomeLink className="px-6 pt-8 pb-6 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M12 3l7 3v6c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
            <path d="M9 12l2.2 2.2L15.5 10" strokeLinecap="round" />
          </svg>
        </div>
        <span className="text-2xl font-bold text-primary">Credify</span>
      </HomeLink>
      <p className="px-6 text-[11px] tracking-wide text-slate-500">CANDIDATE WORKSPACE</p>
      <nav className="flex-1 px-4 mt-4 space-y-1">
        {navItems.map((item) => {
          const active = location.pathname.startsWith(item.path)
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium ${
                active ? 'bg-blue-50 text-primary font-semibold' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>
      <div className="px-6 pb-4">
        <LogoutLink className="flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50" />
      </div>
    </aside>
  )
}

function formatDuration(minutes) {
  if (!minutes) return 'No time limit'
  if (minutes < 60) return `${minutes} minutes`
  const h = Math.floor(minutes / 60), m = minutes % 60
  return `${h} hour${h === 1 ? '' : 's'}${m ? ` ${m} min` : ''}`
}

export default function AssessmentInstructionsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [assessment, setAssessment] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    setError('')
    api
      .get(`/api/assessments/${id}`)
      .then(setAssessment)
      .catch((err) => setError(err.message || 'Could not load this assessment.'))
      .finally(() => setLoading(false))
  }, [id])

  const limit = assessment?.attemptLimit
  const noAttemptsLeft = limit && limit.remaining <= 0
  const questionCount = assessment?.questions?.length ?? 0

  const row = (label, value, testId) => (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span data-testid={testId} className="font-semibold text-slate-900">{value}</span>
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-50">
      <CandidateSidebar />
      <div className="ml-60">
        <header className="bg-white border-b border-slate-200 px-10 py-7 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{assessment ? `${assessment.title} Assessment` : 'Assessment'}</h1>
            <p className="text-sm text-slate-500 mt-1">Review the details before you begin.</p>
          </div>
          <HeaderMenus />
        </header>

        <main className="p-10 flex justify-center">
          <div className="bg-white rounded-2xl border border-slate-200 p-10 max-w-md w-full">
            {loading ? (
              <p className="text-center text-sm text-slate-500">Loading…</p>
            ) : error ? (
              <div className="text-center space-y-4">
                <p role="alert" className="text-sm text-red-600">{error}</p>
                <Link to="/candidate/assessments" className="text-sm font-semibold text-primary hover:underline">← Back to assessments</Link>
              </div>
            ) : (
              <>
                <h2 className="text-xl font-semibold text-slate-900 text-center">{assessment.title}</h2>
                <p className="text-sm text-slate-500 text-center mb-6">
                  {[assessment.skill?.name, assessment.difficulty && `${assessment.difficulty} difficulty`].filter(Boolean).join(' · ')}
                </p>
                {assessment.description && <p className="text-sm text-slate-600 text-center mb-6">{assessment.description}</p>}

                <div className="border-t border-slate-100 pt-5 space-y-3">
                  {row('Duration', formatDuration(assessment.durationMinutes), 'duration')}
                  {row('Questions', `${questionCount} question${questionCount === 1 ? '' : 's'}`, 'questions')}
                  {row('Passing score', `${assessment.passingScore}%`, 'passing')}
                  {limit && row('Attempts allowed', limit.max, 'attempts')}
                  {limit && row('Attempts used', limit.used, 'attempts-used')}
                </div>

                <div className="border-t border-slate-100 mt-5 pt-5 space-y-1.5">
                  {assessment.durationMinutes ? (
                    <p className="text-xs text-slate-500">• The timer starts as soon as you begin.</p>
                  ) : null}
                  <p className="text-xs text-slate-500">• Your answers are submitted together when you finish.</p>
                  <p className="text-xs text-slate-500">• Make sure you have a stable connection.</p>
                </div>

                {noAttemptsLeft && (
                  <p role="alert" className="mt-5 text-sm text-red-600 text-center">
                    You've used all {limit.max} attempt{limit.max === 1 ? '' : 's'} allowed for this assessment.
                  </p>
                )}
                {questionCount === 0 && (
                  <p role="alert" className="mt-5 text-sm text-red-600 text-center">This assessment has no questions yet.</p>
                )}
                <button
                  onClick={() => navigate(`/candidate/assessments/${id}/screen`)}
                  disabled={noAttemptsLeft || questionCount === 0}
                  className="w-full mt-6 py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Begin assessment
                </button>
                <Link to="/candidate/assessments" className="mt-3 block text-center text-sm font-medium text-slate-500 hover:text-slate-700">
                  Cancel
                </Link>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
