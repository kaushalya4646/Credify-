// src/pages/MaintenancePage.jsx
// Where candidates and recruiters are sent while maintenance mode is on (instead
// of the login page). No sign-in form. Polls the public maintenance status and
// shows the admin's "back online" estimate, if there is one, as a live countdown.
import { Link } from 'react-router-dom'
import { useMaintenanceStatus } from '../hooks/useMaintenanceStatus'
import { formatApproxDuration, formatStartTime } from '../utils/maintenance'

export default function MaintenancePage() {
  const { loaded, active, endMs, remainingEndMs } = useMaintenanceStatus(true)
  // Until the first check answers, assume it's on: that's why people get here.
  const over = loaded && !active

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
      <div data-testid="maintenance-page" className="bg-white rounded-2xl border border-slate-200 p-12 max-w-md w-full text-center">
        <div className="w-14 h-14 rounded-xl bg-primary mx-auto flex items-center justify-center mb-6">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" />
          </svg>
        </div>

        {over ? (
          <>
            <h1 className="text-2xl font-semibold text-slate-900 mb-2">Credify is back online</h1>
            <p className="text-sm text-slate-500 mb-8">Maintenance is over. You can log in again.</p>
            <Link
              to="/login"
              className="inline-flex items-center justify-center w-full py-3 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-primary-dark"
            >
              Go to log in
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold text-slate-900 mb-2">Credify is currently under maintenance</h1>
            <p className="text-sm text-slate-500">
              We're making some improvements. Your account and data are safe; please check back soon.
            </p>
            {endMs != null && (
              <p data-testid="maintenance-estimate" className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
                {remainingEndMs > 0 ? (
                  <>
                    Back online in approximately{' '}
                    <span data-testid="maintenance-estimate-countdown" className="font-semibold tabular-nums">
                      {formatApproxDuration(remainingEndMs)}
                    </span>{' '}
                    <span className="text-slate-500">(around {formatStartTime(endMs)})</span>
                  </>
                ) : (
                  "We'll be back online shortly."
                )}
              </p>
            )}
            <p className="mt-8 text-xs text-slate-400">
              This page updates by itself. Administrators can still <Link to="/login" className="underline">sign in</Link>.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
