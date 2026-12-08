import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useMaintenanceStatus } from "../hooks/useMaintenanceStatus";
import { formatCountdown, formatStartTime } from "../utils/maintenance";

// Dismissing the popup is remembered for this tab (sessionStorage, so it survives
// reloads and navigation) and only for that exact start time: a new schedule
// shows it again.
const DISMISSED_KEY_PREFIX = "credify_maintenance_popup_dismissed:";

function isDismissed(scheduledAt) {
  try {
    return sessionStorage.getItem(DISMISSED_KEY_PREFIX + scheduledAt) === "1";
  } catch {
    return false; // storage unavailable: show it (closing still hides it on this page)
  }
}

// Shown to signed-in candidates and recruiters, on every page, while maintenance
// is scheduled: a live countdown to when they'll be signed out (red, as it's
// urgent), plus a popup with the same warning the first time they see a given
// schedule. The banner stays until maintenance starts or is cancelled, whether or
// not the popup was closed. When maintenance starts, the status check gets the
// usual "under maintenance" response and the API client signs them out.
export default function MaintenanceBanner() {
  const { user } = useAuth();
  const watching = user?.role === "CANDIDATE" || user?.role === "RECRUITER";
  const { targetMs, remainingMs, endMs, scheduledAt } = useMaintenanceStatus(watching);
  // Start times closed on this page (in addition to sessionStorage).
  const [closed, setClosed] = useState([]);

  if (!watching || targetMs == null) return null;
  const starting = remainingMs === 0;
  const showPopup = !!scheduledAt && !closed.includes(scheduledAt) && !isDismissed(scheduledAt);

  function closePopup() {
    try {
      sessionStorage.setItem(DISMISSED_KEY_PREFIX + scheduledAt, "1");
    } catch {
      // storage unavailable: it stays closed on this page only
    }
    setClosed((c) => [...c, scheduledAt]);
  }

  return (
    <>
      {/* Keeps the end of the page reachable above the banner. */}
      <div aria-hidden="true" className="h-16" />
      <div
        data-testid="maintenance-banner"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-red-300 bg-red-50 px-6 py-3 text-sm text-red-900 shadow-lg"
      >
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <span aria-hidden="true" className="text-lg text-red-600">⚠</span>
          {/* Announced once when it appears, not every second. */}
          <p role="status" className="sr-only">
            Scheduled maintenance at {formatStartTime(targetMs)}. You'll be signed out then.
          </p>
          <p aria-hidden="true">
            {starting ? (
              <span className="font-semibold">Maintenance is starting. You'll be signed out now.</span>
            ) : (
              <>
                <span className="font-semibold">Scheduled maintenance:</span> Credify will be unavailable in{" "}
                <span data-testid="maintenance-countdown" className="font-semibold tabular-nums">
                  {formatCountdown(remainingMs)}
                </span>{" "}
                (at {formatStartTime(targetMs)}). Please save your work. You'll be signed out when it starts.
                {endMs != null && endMs > targetMs && <> Expected back by {formatStartTime(endMs)}.</>}
              </>
            )}
          </p>
        </div>
      </div>
      {showPopup && (
        <MaintenancePopup targetMs={targetMs} remainingMs={remainingMs} endMs={endMs} onClose={closePopup} />
      )}
    </>
  );
}

// The red alert shown once per schedule. Closed with ×, "OK, got it" or Escape.
function MaintenancePopup({ targetMs, remainingMs, endMs, onClose }) {
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const starting = remainingMs === 0;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="maintenance-popup-title"
        aria-describedby="maintenance-popup-body"
        data-testid="maintenance-popup"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-red-300 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 bg-red-600 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-lg">⚠</span>
            <h2 id="maintenance-popup-title" className="text-lg font-semibold">Scheduled maintenance</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg px-2 text-2xl leading-none text-white/90 hover:bg-white/20 hover:text-white"
          >
            ×
          </button>
        </div>
        <div id="maintenance-popup-body" className="space-y-3 px-6 py-5 text-sm text-red-900">
          {starting ? (
            <p className="font-semibold">Maintenance is starting. You'll be signed out now.</p>
          ) : (
            <>
              <p>
                Credify will be unavailable for maintenance in{" "}
                <span data-testid="maintenance-popup-countdown" className="font-semibold tabular-nums">
                  {formatCountdown(remainingMs)}
                </span>
                , at <span className="font-semibold">{formatStartTime(targetMs)}</span>.
              </p>
              <p className="rounded-lg bg-red-50 px-3 py-2 font-medium">
                You'll be signed out when it starts. Please save your work before then.
              </p>
              {endMs != null && endMs > targetMs && <p>Expected back by {formatStartTime(endMs)}.</p>}
            </>
          )}
          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
            >
              OK, got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
