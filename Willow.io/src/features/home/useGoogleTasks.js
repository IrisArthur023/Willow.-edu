import { useCallback, useEffect, useRef, useState } from "react";
import { googleLogout, useGoogleLogin } from "@react-oauth/google";
import { studyApi } from "../../services/studyApi";

const TOKEN_KEY = "grove_google_tasks_token";
const CACHE_TTL_MS = 60_000;
const TASKS_SCOPE = "https://www.googleapis.com/auth/tasks.readonly";

let cache = { tasks: null, fetchedAt: 0 };

function readFreshCache() {
  return cache.tasks && Date.now() - cache.fetchedAt < CACHE_TTL_MS ? cache.tasks : null;
}

function readStoredToken() {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.sessionStorage?.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken) return null;
    if (parsed.expiresAt && parsed.expiresAt <= Date.now() + 30_000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function storeToken({ accessToken, expiresAt }) {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage?.setItem(TOKEN_KEY, JSON.stringify({ accessToken, expiresAt }));
  } catch {
    // sessionStorage unavailable (SSR / private mode) — token stays in memory only.
  }
}

function clearStoredToken() {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage?.removeItem(TOKEN_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}

async function fetchGoogleTasks(token, signal) {
  const res = await fetch(
    "https://www.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&showHidden=true&maxResults=50",
    {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    },
  );
  if (res.status === 401) {
    const err = new Error("Google Tasks access expired. Please reconnect.");
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`Google Tasks request failed (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  return (data.items || []).filter((task) => task.deleted !== true);
}

export function useGoogleTasks() {
  const [googleTasks, setGoogleTasks] = useState(() => readFreshCache() || []);
  const [status, setStatus] = useState(() => (readFreshCache() ? "ok" : "idle"));
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const loadWithToken = useCallback(async (token) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading");
    setError(null);
    try {
      const items = await fetchGoogleTasks(token, controller.signal);
      if (controller.signal.aborted) return false;
      cache = { tasks: items, fetchedAt: Date.now() };
      setGoogleTasks(items);
      setStatus("ok");
      return true;
    } catch (err) {
      if (err?.name === "AbortError" || controller.signal.aborted) return false;
      if (err?.status === 401) {
        clearStoredToken();
        cache = { tasks: null, fetchedAt: 0 };
      }
      setGoogleTasks([]);
      setStatus("error");
      setError(err?.message || "Couldn't load Google Tasks.");
      return false;
    }
  }, []);

  const gisLogin = useGoogleLogin({
    scope: TASKS_SCOPE,
    onSuccess: (response) => {
      if (!response?.access_token) {
        setStatus("error");
        setError("Google did not return an access token. Please try again.");
        return;
      }
      const expiresAt = Date.now() + (Number(response.expires_in) || 3600) * 1000;
      storeToken({ accessToken: response.access_token, expiresAt });
      loadWithToken(response.access_token);
    },
    onError: () => {
      setStatus("error");
      setError("Google Tasks connection was cancelled or could not be completed.");
    },
  });

  const login = useCallback(async () => {
    // Prefer the backend-refreshed token when available, else fall back to GIS.
    try {
      const backend = await studyApi.google?.getTasksAccessToken?.();
      if (backend?.accessToken) {
        const expiresAt = backend.expiresAt
          ? new Date(backend.expiresAt).getTime() || Date.now() + 3600_000
          : Date.now() + 3600_000;
        storeToken({ accessToken: backend.accessToken, expiresAt });
        const loaded = await loadWithToken(backend.accessToken);
        if (loaded) return;
        // Backend token was rejected (e.g. missing tasks scope) — re-consent via GIS below.
      }
    } catch {
      // Backend unavailable / not connected — fall through to GIS / backend connect.
    }
    const hasGisClient = Boolean(import.meta.env?.VITE_GOOGLE_CLIENT_ID);
    if (!hasGisClient && studyApi.google?.connectTasks) {
      try {
        await studyApi.google.connectTasks(undefined, typeof window !== "undefined" ? window.location.pathname : "/");
        return;
      } catch {
        // Fall through to GIS below.
      }
    }
    gisLogin();
  }, [gisLogin, loadWithToken]);

  const signOut = useCallback(async () => {
    abortRef.current?.abort();
    clearStoredToken();
    cache = { tasks: null, fetchedAt: 0 };
    setGoogleTasks([]);
    setStatus("idle");
    setError(null);
    try {
      googleLogout();
    } catch {
      // GIS not loaded — nothing to disable.
    }
    try {
      await studyApi.google?.disconnectTasks?.();
    } catch {
      // Backend disconnect is best-effort; local state is already cleared.
    }
  }, []);

  useEffect(() => {
    if (cache.tasks && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const stored = readStoredToken();
      if (stored) {
        await loadWithToken(stored.accessToken);
        return;
      }
      try {
        const backend = await studyApi.google?.getTasksAccessToken?.();
        if (cancelled || !backend?.accessToken) return;
        const expiresAt = backend.expiresAt
          ? new Date(backend.expiresAt).getTime() || Date.now() + 3600_000
          : Date.now() + 3600_000;
        storeToken({ accessToken: backend.accessToken, expiresAt });
        await loadWithToken(backend.accessToken);
      } catch {
        // Not connected / backend unavailable — stay idle so the Connect button shows.
      }
    })();
    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [loadWithToken]);

  return { googleTasks, status, login, signOut, error };
}
