import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api/client";

const POLL_MS = 10000;

// Polls GET /api/maintenance-status every 10 seconds while `enabled`, and ticks
// every second while a start time is scheduled, so the countdown is live between
// polls. Returns { loaded, active, scheduledAt, targetMs, remainingMs, endMs, remainingEndMs, refresh }.
// scheduledAt is the server's start time as sent (ISO text): it identifies a schedule.
//
// targetMs is the start time and endMs the admin's "back online" estimate, both
// on this browser's clock (corrected by the server's clock, so a wrong local
// clock doesn't skew the countdown). Either is null when not set.
//
// For candidates and recruiters, once maintenance is on the poll gets the usual
// "under maintenance" response and the API client signs them out.
export function useMaintenanceStatus(enabled) {
  const [status, setStatus] = useState({ loaded: false, active: false, scheduledAt: null, targetMs: null, endMs: null });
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
        scheduledAt: s.scheduledAt ?? null,
        targetMs: s.scheduledAt ? new Date(s.scheduledAt).getTime() - offset : null,
        endMs: s.estimatedEndAt ? new Date(s.estimatedEndAt).getTime() - offset : null,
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
      setStatus({ loaded: false, active: false, scheduledAt: null, targetMs: null, endMs: null });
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

  // Live countdowns between polls.
  const { targetMs, endMs } = status;
  const counting = targetMs != null || endMs != null;
  useEffect(() => {
    if (!counting) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [counting]);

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
    remainingEndMs: endMs == null ? null : Math.max(0, endMs - now),
    refresh,
  };
}
