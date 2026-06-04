import { useState, useEffect, useCallback, useRef } from 'react';
import { apiUrl, getAuthHeader } from '../lib/api';
import { PatientProfile } from '../types';

const CACHE_KEY_PREFIX = 'meiosis_profile_cache_v1_';
const STALE_MS         = 90_000; // 90 s — consider cache stale after this

interface CacheEntry {
  data     : PatientProfile;
  fetchedAt: number; // epoch ms
}

function readCache(patientId: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY_PREFIX + patientId);
    if (!raw) return null;
    return JSON.parse(raw) as CacheEntry;
  } catch {
    return null;
  }
}

function writeCache(patientId: string, data: PatientProfile) {
  try {
    const entry: CacheEntry = { data, fetchedAt: Date.now() };
    localStorage.setItem(CACHE_KEY_PREFIX + patientId, JSON.stringify(entry));
  } catch { /* storage full — ignore */ }
}

export function usePatientProfile(patientId: string | undefined) {
  // Seed state from cache immediately so the UI can render without waiting
  const [data, setData] = useState<PatientProfile | null>(() => {
    if (!patientId) return null;
    return readCache(patientId)?.data ?? null;
  });

  // Only show the loading spinner when there's no cached data at all
  const [isLoading, setIsLoading] = useState<boolean>(!data);
  const [error, setError]         = useState<string | null>(null);

  // Track in-flight fetch so we don't double-fire
  const fetchingRef = useRef(false);

  const fetchProfile = useCallback(async (force = false) => {
    if (!patientId) {
      setIsLoading(false);
      return;
    }

    // Skip if a fetch is already in progress
    if (fetchingRef.current) return;

    if (!force) {
      const cached = readCache(patientId);
      if (cached && Date.now() - cached.fetchedAt < STALE_MS) {
        // Data is fresh — no need to refetch
        // CRITICAL FIX: If state was initialized as null because patientId wasn't ready on mount,
        // we must populate the state from the cache here!
        setData(prev => {
          if (!prev) return cached.data;
          return prev;
        });
        setIsLoading(false);
        return;
      }
    }

    fetchingRef.current = true;
    // Only show the full-page spinner when we have no data at all
    if (!data) setIsLoading(true);
    setError(null);

    try {
      const url = apiUrl(`patient/profile?id=${patientId}`);
      const response = await fetch(url, {
        headers: { ...getAuthHeader() },
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(errorBody.error || `Server responded with ${response.status}`);
      }

      const profileData: PatientProfile = await response.json();
      if (!profileData) throw new Error('Patient record not found in database.');

      writeCache(patientId, profileData);
      setData(profileData);
    } catch (err: any) {
      console.error('[Meiosis Data Sync Error]', err);
      // Only surface the error to the UI when we have no data to show
      if (!data) {
        setError(err.message || 'Connectivity error. Check if backend is running on port 5002.');
      }
    } finally {
      setIsLoading(false);
      fetchingRef.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  // Initial fetch (background — doesn't block render when cache hit)
  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Re-fetch when tab regains focus, but only if data is stale
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchProfile(); // will no-op if data is still fresh
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fetchProfile]);

  const refresh = useCallback(() => fetchProfile(true), [fetchProfile]);

  return { data, isLoading, error, refresh };
}
