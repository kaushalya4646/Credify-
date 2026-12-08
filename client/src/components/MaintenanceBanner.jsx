import { useAuth } from "../context/AuthContext";
import { useMaintenanceStatus } from "../hooks/useMaintenanceStatus";
import { formatCountdown, formatStartTime } from "../utils/maintenance";

// Shown to signed-in candidates and recruiters, on every page, while maintenance
// is scheduled: a live countdown to when they'll be signed out. It disappears if
// the admin cancels. When maintenance starts, the status check gets the usual
// "under maintenance" response and the API client signs them out.
export default function MaintenanceBanner() {
  const { user } = useAuth();
  const watching = user?.role === "CANDIDATE" || user?.role === "RECRUITER";
  const { targetMs, remainingMs, endMs } = useMaintenanceStatus(watching);

  if (!watching || targetMs == null) return null;
  const starting = remainingMs === 0;

  return (
    <>
      {/* Keeps the end of the page reachable above the banner. */}
      <div aria-hidden="true" className="h-16" />
      <div
        data-testid="maintenance-banner"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-amber-300 bg-amber-50 px-6 py-3 text-sm text-amber-900 shadow-lg"
      >
        <div className="mx-auto flex max-w-5xl items-center gap-3">
          <span aria-hidden="true" className="text-lg">⚠</span>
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
    </>
  );
}
