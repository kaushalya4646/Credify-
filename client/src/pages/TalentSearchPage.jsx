import { Link } from 'react-router-dom'

// What recruiters can really do on Credify (Find Candidates + Saved Candidates).
// There is deliberately no public/anonymous search: only signed-in recruiters can
// search, and only candidates who made their profile visible appear.
const features = [
  {
    title: 'Search by verified skills',
    text: 'Search candidates by name, career role or a skill they have verified through a Credify assessment, and open a profile to see their verified skills and assessment results.',
  },
  {
    title: 'Filter by career role',
    text: 'Narrow results to candidates targeting a specific career role or holding a specific verified skill, and see how much of their target role their verified skills cover.',
  },
  {
    title: 'Only candidates who opted in',
    text: 'Results include only candidates who have chosen to make their profile visible to recruiters. Private profiles never appear in search.',
  },
  {
    title: 'Save and track candidates',
    text: 'Save candidates to your shortlist, filter and sort it by match, experience or date saved, and keep track of who you have contacted.',
  },
]

export default function TalentSearchPage() {
  return (
    <div className="min-h-screen bg-[#f6f8fb] flex flex-col">
      <Navbar dark />

      <section className="bg-[#0f172a] pb-16 pt-14 px-6 text-center">
        <h1 className="text-3xl md:text-4xl font-bold text-white">Hire on proven skill, not resumes</h1>
        <p className="text-slate-400 mt-4 max-w-2xl mx-auto">
          Recruiters on Credify search candidates by the skills they have verified through assessments.
          Create a recruiter account to start searching.
        </p>
      </section>

      <main className="flex-1 max-w-5xl mx-auto px-6 py-12 w-full">
        <p className="text-xs font-semibold text-gray-500 mb-4">WHAT RECRUITERS CAN DO</p>
        <div className="grid md:grid-cols-2 gap-4" data-testid="talent-features">
          {features.map((f) => (
            <div key={f.title} className="bg-white rounded-2xl border border-slate-200 p-6">
              <h3 className="font-semibold text-gray-900">{f.title}</h3>
              <p className="text-sm text-gray-600 mt-2 leading-relaxed">{f.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link to="/register?role=recruiter" className="px-6 py-3 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary-dark">
            Sign up as a recruiter
          </Link>
          <Link to="/request-demo" className="px-6 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-gray-900 hover:bg-slate-50">
            Request a demo
          </Link>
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