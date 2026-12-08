import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";

const POLL_MS = 10000;

// Polls GET /api/maintenance-status every 10 seconds while `enabled`, and ticks
// every second while a start time is scheduled, so the countdown is live between
// polls. Returns { loaded, active, targetMs, remainingMs, refresh }.
//
// targetMs is the start time on this browser's clock (corrected by the server's
// clock, so a wrong local clock doesn't skew the countdown).
//
// For candidates and recruiters, once maintenance is on the poll gets the usual
// "under maintenance" response and the API client signs them out.
export function useMaintenanceStatus(enabled) {
  const [status, setStatus] = useState({ loaded: false, active: false, targetMs: null });
  const [now, setNow] = useState(() => Date.now());
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const s = await api.get("/api/maintenance-status");
      if (!alive.current) return;
      const offset = new Date(s.serverTime).getTime() - Date.now(); // server clock minus ours
      setStatus({
        loaded: true,
        active: s.active,
        targetMs: s.scheduledAt ? new Date(s.scheduledAt).getTime() - offset : null,
      });
      setNow(Date.now());
    } catch {
      // Maintenance starting is handled by the API client (sign-out). Anything
      // else (e.g. a network blip): keep what we have and try again next poll.
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    if (!enabled) {
      setStatus({ loaded: false, active: false, targetMs: null });
      return () => {
        alive.current = false;
      };
    }
    refresh();
    const poll = setInterval(refresh, POLL_MS);
    return () => {
      alive.current = false;
      clearInterval(poll);
    };
  }, [enabled, refresh]);

  // Live countdown between polls.
  const { targetMs } = status;
  useEffect(() => {
    if (targetMs == null) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [targetMs]);

  // Once the countdown reaches zero, check every 2 seconds instead of waiting for
  // the next regular poll, so the switch to maintenance shows promptly.
  const due = targetMs != null && now >= targetMs;
  useEffect(() => {
    if (!due) return;
    const check = setInterval(refresh, 2000);
    return () => clearInterval(check);
  }, [due, refresh]);

  return {
    ...status,
    remainingMs: targetMs == null ? null : Math.max(0, targetMs - now),
    refresh,
  };
}
