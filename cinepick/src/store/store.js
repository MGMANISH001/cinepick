import { useCallback, useMemo, useSyncExternalStore } from "react";
const STORAGE_KEY = "cinepick:profiles";
const ACTIVE_KEY = "cinepick:active-profile";
const DEFAULT_PROFILES = [
  { id: "p1", name: "Alex", color: "#e11d48" },
  { id: "p2", name: "Sam", color: "#7c3aed" },
  { id: "p3", name: "Jordan", color: "#0ea5e9" },
];
const PROFILE_COLORS = [
  "#e11d48",
  // rose
  "#7c3aed",
  // violet
  "#0ea5e9",
  // sky
  "#16a34a",
  // green
  "#f59e0b",
  // amber
  "#ec4899",
  // pink
  "#14b8a6",
  // teal
  "#f97316"
  // orange
];
function profileInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
let profilesCache = null;
let activeCache = null;
const listeners = /* @__PURE__ */ new Set();
function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
function readProfiles() {
  if (typeof window === "undefined") return DEFAULT_PROFILES;
  const stored = safeParse(
      window.localStorage.getItem(STORAGE_KEY),
      DEFAULT_PROFILES
  );
  if (!Array.isArray(stored) || stored.length === 0) return DEFAULT_PROFILES;
  return stored;
}
function readActive() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_KEY);
}
function writeProfiles(list) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
  }
}
function writeActive(id) {
  if (typeof window === "undefined") return;
  try {
    if (id === null) window.localStorage.removeItem(ACTIVE_KEY);
    else window.localStorage.setItem(ACTIVE_KEY, id);
  } catch {
  }
}
function getProfilesSnapshot() {
  if (profilesCache === null) profilesCache = readProfiles();
  return profilesCache;
}
function getActiveSnapshot() {
  if (activeCache === null) activeCache = readActive();
  return activeCache ?? "";
}
function getServerProfilesSnapshot() {
  return DEFAULT_PROFILES;
}
function getServerActiveSnapshot() {
  return "";
}
function emit() {
  for (const l of listeners) l();
}
function subscribeProfiles(callback) {
  listeners.add(callback);
  if (typeof window !== "undefined") {
    const handler = (e) => {
      if (e.key === STORAGE_KEY) {
        profilesCache = readProfiles();
        callback();
      }
    };
    window.addEventListener("storage", handler);
    return () => {
      listeners.delete(callback);
      window.removeEventListener("storage", handler);
    };
  }
  return () => {
    listeners.delete(callback);
  };
}
function subscribeActive(callback) {
  listeners.add(callback);
  if (typeof window !== "undefined") {
    const handler = (e) => {
      if (e.key === ACTIVE_KEY) {
        activeCache = readActive();
        callback();
      }
    };
    window.addEventListener("storage", handler);
    return () => {
      listeners.delete(callback);
      window.removeEventListener("storage", handler);
    };
  }
  return () => {
    listeners.delete(callback);
  };
}
function useProfile() {
  const profiles = useSyncExternalStore(
      subscribeProfiles,
      getProfilesSnapshot,
      getServerProfilesSnapshot
  );
  const activeId = useSyncExternalStore(
      subscribeActive,
      getActiveSnapshot,
      getServerActiveSnapshot
  );
  const activeProfile = useMemo(
      () => profiles.find((p) => p.id === activeId) ?? null,
      [profiles, activeId]
  );
  const setActive = useCallback((id) => {
    activeCache = id;
    writeActive(id);
    emit();
  }, []);
  const addProfile = useCallback((name, color) => {
    const id = `p${Date.now()}`;
    const next = [...getProfilesSnapshot(), { id, name, color }];
    profilesCache = next;
    writeProfiles(next);
    activeCache = id;
    writeActive(id);
    emit();
  }, []);
  const removeProfile = useCallback((id) => {
    const next = getProfilesSnapshot().filter((p) => p.id !== id);
    profilesCache = next.length > 0 ? next : DEFAULT_PROFILES;
    writeProfiles(profilesCache);
    // Purge this profile's personal data so a future profile with the same
    // generated id never inherits an old watchlist or quiz result.
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(WL_PREFIX + id);
        window.localStorage.removeItem(QUIZ_PREFIX + id);
      } catch {
      }
    }
    if (activeCache === id) {
      activeCache = null;
      writeActive(null);
    }
    emit();
  }, []);
  const signOut = useCallback(() => {
    activeCache = null;
    writeActive(null);
    emit();
  }, []);
  return {
    profiles,
    activeProfile,
    activeId,
    setActive,
    addProfile,
    removeProfile,
    signOut
  };
}

// ------------------------------------------------------------
// Watchlist — PER PROFILE.
// Each profile gets its own key: movie-recs:watchlist:<profileId>.
// The pre-profile build stored one shared list under the legacy key
// "movie-recs:watchlist"; on first read it is adopted by whichever
// profile signs in first (so no saved films are lost), then removed,
// and every profile stays independent from that point on.
// ------------------------------------------------------------
const LEGACY_WL_KEY = "movie-recs:watchlist";
const WL_PREFIX = "movie-recs:watchlist:";
const EMPTY_IDS = [];
let currentWlKey = null;
let wlCache = { key: null, ids: EMPTY_IDS };
const wlListeners = /* @__PURE__ */ new Set();

function wlKeyFor(profileId) {
  return profileId ? WL_PREFIX + profileId : null;
}

function readIdsFor(key) {
  if (!key || typeof window === "undefined") return EMPTY_IDS;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw != null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const ids = parsed.filter((x) => typeof x === "string");
        return ids.length > 0 ? ids : EMPTY_IDS;
      }
    }
  } catch {
  }
  // One-time legacy migration (see block comment above).
  try {
    const legacy = window.localStorage.getItem(LEGACY_WL_KEY);
    if (legacy != null) {
      let ids = EMPTY_IDS;
      try {
        const parsed = JSON.parse(legacy);
        if (Array.isArray(parsed)) {
          ids = parsed.filter((x) => typeof x === "string");
        }
      } catch {
        ids = EMPTY_IDS;
      }
      window.localStorage.removeItem(LEGACY_WL_KEY);
      window.localStorage.setItem(key, JSON.stringify(ids));
      return ids.length > 0 ? ids : EMPTY_IDS;
    }
  } catch {
  }
  return EMPTY_IDS;
}

function writeIdsFor(key, ids) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
  } catch {
  }
}

function getWlSnapshot() {
  // Profile switched (or first read): reload from the new key.
  if (wlCache.key !== currentWlKey) {
    wlCache = { key: currentWlKey, ids: readIdsFor(currentWlKey) };
  }
  return wlCache.ids;
}
function getWlServerSnapshot() {
  return EMPTY_IDS;
}
function wlEmit() {
  for (const l of wlListeners) l();
}
function wlSubscribe(callback) {
  wlListeners.add(callback);
  if (typeof window !== "undefined") {
    const handler = (e) => {
      // React to this profile's list changing in another tab (e.key === null
      // means localStorage.clear()).
      if (e.key === null || e.key === currentWlKey) {
        wlCache = { key: currentWlKey, ids: readIdsFor(currentWlKey) };
        callback();
      }
    };
    window.addEventListener("storage", handler);
    return () => {
      wlListeners.delete(callback);
      window.removeEventListener("storage", handler);
    };
  }
  return () => {
    wlListeners.delete(callback);
  };
}

function useWatchlist(activeId) {
  // Bind the store to the active profile. App.jsx calls this with
  // profile.activeId, so switching profiles re-keys the storage
  // synchronously during the next render — no shared state.
  currentWlKey = wlKeyFor(activeId);
  const likedIds = useSyncExternalStore(
      wlSubscribe,
      getWlSnapshot,
      getWlServerSnapshot
  );
  const toggle = useCallback((id) => {
    if (!currentWlKey) return;
    const current = getWlSnapshot();
    const next = current.includes(id)
        ? current.filter((x) => x !== id)
        : [...current, id];
    wlCache = { key: currentWlKey, ids: next };
    writeIdsFor(currentWlKey, next);
    wlEmit();
  }, []);
  const isLiked = useCallback((id) => getWlSnapshot().includes(id), []);
  const clear = useCallback(() => {
    if (!currentWlKey) return;
    wlCache = { key: currentWlKey, ids: EMPTY_IDS };
    writeIdsFor(currentWlKey, EMPTY_IDS);
    wlEmit();
  }, []);
  const hydrated = typeof window !== "undefined";
  return { likedIds, toggle, isLiked, clear, hydrated };
}

// ------------------------------------------------------------
// Mood-quiz result — PER PROFILE (cinepick:quiz:<profileId>).
// Keeps "Your Picks" private to each profile and restores them
// when the profile returns, instead of one quiz result leaking
// across profiles.
// ------------------------------------------------------------
const QUIZ_PREFIX = "cinepick:quiz:";
let currentQuizKey = null;
let quizCache = { key: null, value: null };
const quizListeners = /* @__PURE__ */ new Set();

function readQuizFor(key) {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
        parsed &&
        typeof parsed === "object" &&
        Array.isArray(parsed.genres) &&
        Array.isArray(parsed.moods)
    ) {
      return {
        genres: parsed.genres.filter((g) => typeof g === "string"),
        moods: parsed.moods.filter((m) => typeof m === "string"),
      };
    }
  } catch {
  }
  return null;
}

function getQuizSnapshot() {
  if (quizCache.key !== currentQuizKey) {
    quizCache = { key: currentQuizKey, value: readQuizFor(currentQuizKey) };
  }
  return quizCache.value;
}
function getQuizServerSnapshot() {
  return null;
}
function quizEmit() {
  for (const l of quizListeners) l();
}
function quizSubscribe(callback) {
  quizListeners.add(callback);
  if (typeof window !== "undefined") {
    const handler = (e) => {
      if (e.key === null || e.key === currentQuizKey) {
        quizCache = { key: currentQuizKey, value: readQuizFor(currentQuizKey) };
        callback();
      }
    };
    window.addEventListener("storage", handler);
    return () => {
      quizListeners.delete(callback);
      window.removeEventListener("storage", handler);
    };
  }
  return () => {
    quizListeners.delete(callback);
  };
}

function useQuizResult(activeId) {
  currentQuizKey = activeId ? QUIZ_PREFIX + activeId : null;
  const quizResult = useSyncExternalStore(
      quizSubscribe,
      getQuizSnapshot,
      getQuizServerSnapshot
  );
  const saveQuiz = useCallback((result) => {
    if (!currentQuizKey) return;
    quizCache = { key: currentQuizKey, value: result };
    try {
      window.localStorage.setItem(currentQuizKey, JSON.stringify(result));
    } catch {
    }
    quizEmit();
  }, []);
  const clearQuiz = useCallback(() => {
    if (!currentQuizKey) return;
    quizCache = { key: currentQuizKey, value: null };
    try {
      window.localStorage.removeItem(currentQuizKey);
    } catch {
    }
    quizEmit();
  }, []);
  return { quizResult, saveQuiz, clearQuiz };
}

export { PROFILE_COLORS, profileInitials, useProfile, useQuizResult, useWatchlist };