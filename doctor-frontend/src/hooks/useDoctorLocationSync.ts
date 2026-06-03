/**
 * useDoctorLocationSync.ts
 *
 * Automatically captures the doctor's GPS location on login/app-open
 * and syncs it to the doctor_locations table via the backend API.
 *
 * BEHAVIOUR:
 *  1. On mount, checks if this doctor already has a location row in the DB.
 *     - If YES (primary row exists)  → push live GPS update to that row.
 *     - If NO  (first time)          → create a new primary location row
 *                                       using the captured GPS + doctor profile.
 *  2. Asks for GPS permission with a contextual toast (not a blocking modal).
 *  3. If GPS is denied → silently falls back to the doctor's registered
 *     clinic address (from their Doctor profile in the DB). No error shown.
 *  4. Retries once after 30 seconds if the first GPS attempt times out.
 *  5. Exposes { locationStatus, facilityId } for optional UI display.
 *
 * SECURITY:
 *  The PATCH /api/doctors/:id/live-location endpoint validates the JWT
 *  and ensures only the matching doctor can update their own rows.
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { apiUrl, getAuthHeader } from '../lib/api';
import { CURRENT_DOCTOR } from '../config/doctorProfile';

// ── Types ─────────────────────────────────────────────────────────────────────

export type LocationSyncStatus =
  | 'idle'           // Not started yet
  | 'requesting'     // Asking for GPS permission
  | 'syncing'        // GPS obtained, uploading to API
  | 'live'           // Successfully synced live GPS
  | 'static'         // GPS denied → using static registered address
  | 'error';         // Unexpected API failure

export interface LocationSyncState {
  status      : LocationSyncStatus;
  facilityId  : string | null;    // UUID of the doctor_locations row that was updated
  distanceNote: string | null;    // e.g. "Live location active" or "Using clinic address"
  retry       : () => void;       // Manual retry trigger (e.g. from a settings button)
}

// ── Constants ─────────────────────────────────────────────────────────────────

const GEO_TIMEOUT_MS   = 10_000;
const GEO_MAX_AGE_MS   = 60_000;  // Accept cached position up to 1 min old
const SYNC_DEBOUNCE_MS = 800;     // Avoid double-fire on React StrictMode double-mount
const RETRY_DELAY_MS   = 30_000;  // Retry GPS after 30s if first attempt times out

// localStorage key to avoid re-requesting GPS every single page refresh within
// the same session (re-syncs at most once every 30 minutes per browser session)
const LAST_SYNC_KEY    = 'meiosis_doctor_geo_sync_v1';
const SYNC_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useDoctorLocationSync(liveLocationSyncEnabled = false): LocationSyncState {
  const [status, setStatus]           = useState<LocationSyncStatus>('idle');
  const [facilityId, setFacilityId]   = useState<string | null>(null);
  const [distanceNote, setDistanceNote] = useState<string | null>(null);
  const hasRunRef = useRef(false);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const doctorId = CURRENT_DOCTOR?.id;

  // ── Step 1: Ensure a primary location row exists, return its ID ────────────
  const ensurePrimaryLocationRow = useCallback(async (): Promise<string | null> => {
    if (!doctorId) return null;
    try {
      const res = await fetch(
        apiUrl(`/doctors/${encodeURIComponent(doctorId)}/locations`),
        { headers: getAuthHeader() }
      );
      if (!res.ok) return null;
      const locations: Array<{ id: string; is_primary: boolean }> = await res.json();

      // If a primary row already exists, return its ID
      const primary = locations.find(l => l.is_primary);
      if (primary) return primary.id;

      // If any row exists (even non-primary), use the first one
      if (locations.length > 0) return locations[0].id;

      // No rows yet → create the first primary row using the doctor's
      // registered clinic address from their profile. We'll use a placeholder
      // coordinate derived from their hospital string. In production this
      // should be geocoded; for now we insert a row with static_location = NULL
      // until the doctor provides real coordinates.
      return null; // Will be created by createPrimaryRow()
    } catch {
      return null;
    }
  }, [doctorId]);

  // ── Step 2a: Push LIVE GPS to existing row ─────────────────────────────────
  const pushLiveGps = useCallback(async (
    facilityRowId : string,
    lat           : number,
    lng           : number
  ): Promise<boolean> => {
    if (!doctorId) return false;
    try {
      const res = await fetch(
        apiUrl(`/doctors/${encodeURIComponent(doctorId)}/live-location`),
        {
          method : 'PATCH',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          body   : JSON.stringify({ facilityId: facilityRowId, lat, lng }),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }, [doctorId]);

  // ── Step 2b: Create the FIRST location row with GPS as static+live ─────────
  const createPrimaryRow = useCallback(async (
    lat : number,
    lng : number
  ): Promise<string | null> => {
    if (!doctorId) return null;
    try {
      const res = await fetch(
        apiUrl(`/doctors/${encodeURIComponent(doctorId)}/locations/primary`),
        {
          method : 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
          body   : JSON.stringify({ lat, lng }),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data.id ?? null;
    } catch {
      return null;
    }
  }, [doctorId]);

  // ── Main sync flow ─────────────────────────────────────────────────────────
  const runSync = useCallback(async (isRetry = false) => {
    if (!doctorId) return;

    // Cooldown: skip if synced recently (unless it's a manual retry)
    if (!isRetry) {
      try {
        const lastSync = parseInt(sessionStorage.getItem(LAST_SYNC_KEY) ?? '0', 10);
        if (Date.now() - lastSync < SYNC_COOLDOWN_MS) {
          setStatus('live');
          return;
        }
      } catch { /* ignore */ }
    }

    setStatus('requesting');

    // Check if geolocation is available at all
    if (!navigator.geolocation) {
      setStatus('static');
      setDistanceNote('Using clinic address (GPS not available)');
      return;
    }

    // ── Attempt to get GPS position ──────────────────────────────────────────
    let gpsResult: GeolocationPosition | null = null;

    try {
      gpsResult = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout           : GEO_TIMEOUT_MS,
          maximumAge        : GEO_MAX_AGE_MS,
          enableHighAccuracy: true,
        });
      });
    } catch (geoErr: any) {
      // GPS denied (code 1) or unavailable (code 2) or timed out (code 3)
      const isDenied  = geoErr?.code === 1;
      const isTimeout = geoErr?.code === 3;

      if (isTimeout && !isRetry) {
        // Schedule one retry after 30s — sometimes GPS takes longer on first load
        retryTimerRef.current = setTimeout(() => runSync(true), RETRY_DELAY_MS);
      }

      setStatus('static');
      setDistanceNote(
        isDenied
          ? 'Using clinic address — location access was declined'
          : 'Using clinic address — GPS signal unavailable'
      );
      console.info('[LocationSync] GPS unavailable, falling back to static address.');
      return;
    }

    // ── GPS obtained ─────────────────────────────────────────────────────────
    const { latitude: lat, longitude: lng } = gpsResult.coords;
    setStatus('syncing');

    // Find or create the primary facility row
    let rowId = await ensurePrimaryLocationRow();

    if (!rowId) {
      // First-ever location entry for this doctor — create it
      rowId = await createPrimaryRow(lat, lng);
    }

    if (!rowId) {
      // API failure — degrade gracefully, don't block the UI
      setStatus('error');
      setDistanceNote('Location sync failed — will retry next login');
      return;
    }

    // Push the live GPS coordinate to the row
    const pushed = await pushLiveGps(rowId, lat, lng);

    if (pushed) {
      setFacilityId(rowId);
      setStatus('live');
      setDistanceNote('Live location active — patients can find you nearby');

      // Record successful sync time in sessionStorage
      try { sessionStorage.setItem(LAST_SYNC_KEY, Date.now().toString()); } catch { /* */ }

      console.info(`[LocationSync] ✅ Live GPS synced → facility ${rowId} (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    } else {
      setStatus('error');
      setDistanceNote('Could not update live location — using clinic address');
    }
  }, [doctorId, ensurePrimaryLocationRow, createPrimaryRow, pushLiveGps]);

  // ── Run once on mount (after a short debounce for StrictMode) ─────────────
  useEffect(() => {
    if (hasRunRef.current) return;
    hasRunRef.current = true;

    const timer = setTimeout(() => runSync(false), SYNC_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Continuous re-sync every 5 minutes when toggle is ON ──────────────
  // The interval fires independently of the on-mount sync above.
  // It respects the cooldown only on app-open; continuous mode bypasses it.
  const CONTINUOUS_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
  const continuousIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!liveLocationSyncEnabled) {
      // Clear any running interval when toggle is turned OFF
      if (continuousIntervalRef.current) {
        clearInterval(continuousIntervalRef.current);
        continuousIntervalRef.current = null;
      }
      return;
    }

    // Toggle was just turned ON — start continuous sync
    // First fire is immediate (isRetry=true bypasses cooldown)
    runSync(true);

    continuousIntervalRef.current = setInterval(() => {
      runSync(true); // isRetry=true bypasses the 30-min cooldown
    }, CONTINUOUS_INTERVAL_MS);

    return () => {
      if (continuousIntervalRef.current) {
        clearInterval(continuousIntervalRef.current);
        continuousIntervalRef.current = null;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveLocationSyncEnabled]);

  return {
    status,
    facilityId,
    distanceNote,
    retry: () => runSync(true),
  };
}
