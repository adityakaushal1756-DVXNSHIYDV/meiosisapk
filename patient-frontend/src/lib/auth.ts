import { useState, useEffect, useRef } from 'react';

export const AUTH_SESSION_KEY = "meiosis_auth_session_v1";
// A backup key for iOS PWA which can sometimes clear localStorage under memory pressure
const AUTH_SESSION_BACKUP_KEY = "meiosis_auth_session_backup_v1";

// For local testing on the new port without needing to route through login.html every time.
// Since the user chose Option A (recommendation), we'll do a mock bypass IF no session is found AND we are in DEV.

export interface AuthSession {
  token: string;
  patientId: string;
  name: string;
  email: string;
  role: "PATIENT" | "DOCTOR" | "ADMIN";
}

/**
 * Saves session to both primary and backup keys for resilience on iOS PWA / mobile
 */
export function persistAuthSession(session: AuthSession) {
  const raw = JSON.stringify(session);
  try { localStorage.setItem(AUTH_SESSION_KEY, raw); } catch (_) {}
  try { localStorage.setItem(AUTH_SESSION_BACKUP_KEY, raw); } catch (_) {}
}

export function loadAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    // 1. Check for session handover via URL (cross-port login support)
    const url = new URL(window.location.href);
    const sessionParam = url.searchParams.get("session");
    if (sessionParam) {
      const parsed = JSON.parse(sessionParam);
      // Write to both keys so it survives iOS PWA restarts
      persistAuthSession(parsed);
      // Clean the URL
      url.searchParams.delete("session");
      window.history.replaceState({}, "", url.toString());
      return parsed;
    }

    // 2. Check primary localStorage key
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Always refresh the backup key on successful reads
      try { localStorage.setItem(AUTH_SESSION_BACKUP_KEY, raw); } catch (_) {}
      return parsed;
    }
    
    // 3. Fallback: check backup key (iOS PWA sometimes clears primary under memory pressure)
    const backup = localStorage.getItem(AUTH_SESSION_BACKUP_KEY);
    if (backup) {
      const parsed = JSON.parse(backup);
      // Restore to primary
      try { localStorage.setItem(AUTH_SESSION_KEY, backup); } catch (_) {}
      console.warn("[Auth] Restored session from backup key");
      return parsed;
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

export function logout() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(AUTH_SESSION_KEY);
    localStorage.removeItem(AUTH_SESSION_BACKUP_KEY);
    window.location.href = getLoginUrl();
  }
}

function getLoginUrl() {
  if (typeof window === "undefined") return "/login.html";

  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    import.meta.env.DEV;

  if (isLocal) {
    const protocol = window.location.protocol;
    const host = window.location.hostname || "localhost";
    return `${protocol}//${host}:5002/login.html`;
  }

  return "/login.html";
}

export function useAuth() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const currentSession = loadAuthSession();
    if (currentSession && currentSession.role === "PATIENT") {
      setSession(currentSession);
      setIsLoading(false);
    } else {
      // Give a 1.5s grace period before redirecting to login.
      // This prevents false-positive logouts on iOS PWA where storage reads
      // can be temporarily unavailable immediately after app resume.
      setIsLoading(true);
      redirectTimerRef.current = setTimeout(() => {
        // Re-check one more time before redirecting
        const retrySession = loadAuthSession();
        if (retrySession && retrySession.role === "PATIENT") {
          setSession(retrySession);
          setIsLoading(false);
        } else {
          window.location.href = getLoginUrl();
        }
      }, 1200);
    }

    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  return { session, isLoading, logout };
}
