// 神秘挑戰 — 前 10 名本地積分榜與設定持久化（純 JS、支援 Node 測試）

export const LEADERBOARD_KEY = "acs-mystery-challenge-leaderboard-v1";
export const META_KEY = "acs-mystery-challenge-meta-v1";
export const LEADERBOARD_LIMIT = 10;
export const MAX_NAME_LENGTH = 16;
export const DEFAULT_PLAYER_NAME = "無名旅人";

function defaultStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizePlayerName(raw, fallback = DEFAULT_PLAYER_NAME) {
  const cleaned = String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const sliced = [...cleaned].slice(0, MAX_NAME_LENGTH).join("").trim();
  if (sliced) return sliced;
  const safeFallback = String(fallback ?? DEFAULT_PLAYER_NAME).trim();
  return [...(safeFallback || DEFAULT_PLAYER_NAME)].slice(0, MAX_NAME_LENGTH).join("");
}

export function normalizeScore(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 99999999) : 0;
}

export function normalizeFloor(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, 100);
}

export function normalizeEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const score = normalizeScore(raw.score);
  const floor = normalizeFloor(raw.floor);
  const stomps = normalizeScore(raw.stomps);
  const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : 0;
  const hero = raw.hero === "lili" ? "lili" : "erdi";
  const cleared = Boolean(raw.cleared);
  const id = typeof raw.id === "string" && raw.id.trim()
    ? raw.id.trim().slice(0, 64)
    : `e-${createdAt}-${score}-${floor}`;
  return {
    id,
    name: sanitizePlayerName(raw.name),
    score,
    floor,
    stomps,
    hero,
    cleared,
    createdAt,
  };
}

export function sortLeaderboard(entries) {
  const normalized = [];
  for (const item of Array.isArray(entries) ? entries : []) {
    const entry = normalizeEntry(item);
    if (entry) normalized.push(entry);
  }
  normalized.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.floor !== a.floor) return b.floor - a.floor;
    if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
    return a.id.localeCompare(b.id);
  });
  return normalized.slice(0, LEADERBOARD_LIMIT);
}

export function loadLeaderboard(storage = defaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return sortLeaderboard(parsed);
  } catch {
    return [];
  }
}

export function saveLeaderboard(entries, storage = defaultStorage()) {
  const trimmed = sortLeaderboard(entries);
  if (storage) {
    try {
      storage.setItem(LEADERBOARD_KEY, JSON.stringify(trimmed));
    } catch {
      /* ignore quota / privacy errors */
    }
  }
  return trimmed;
}

export function qualifiesForLeaderboard(score, entries) {
  const s = normalizeScore(score);
  const board = sortLeaderboard(entries);
  if (board.length < LEADERBOARD_LIMIT) return true;
  return s > board[board.length - 1].score;
}

export function submitScore(payload, storage = defaultStorage()) {
  const current = loadLeaderboard(storage);
  const now = Number.isFinite(Number(payload?.createdAt)) ? Number(payload.createdAt) : Date.now();
  const id = typeof payload?.id === "string" && payload.id.trim()
    ? payload.id.trim().slice(0, 64)
    : `mc-${now}-${Math.random().toString(36).slice(2, 8)}`;
  const entry = normalizeEntry({
    id,
    name: payload?.name,
    score: payload?.score,
    floor: payload?.floor,
    stomps: payload?.stomps,
    hero: payload?.hero,
    cleared: payload?.cleared,
    createdAt: now,
  });
  const next = saveLeaderboard([...current, entry], storage);
  const index = next.findIndex(item => item.id === entry.id);
  return {
    entries: next,
    entry,
    rank: index >= 0 ? index + 1 : null,
    madeBoard: index >= 0,
  };
}

export function loadMeta(storage = defaultStorage()) {
  if (!storage) return { best: 0, muted: false, lastName: "" };
  try {
    const raw = storage.getItem(META_KEY);
    if (!raw) return { best: 0, muted: false, lastName: "" };
    const parsed = JSON.parse(raw);
    return {
      best: normalizeScore(parsed?.best),
      muted: Boolean(parsed?.muted),
      lastName: typeof parsed?.lastName === "string"
        ? sanitizePlayerName(parsed.lastName, "")
        : "",
    };
  } catch {
    return { best: 0, muted: false, lastName: "" };
  }
}

export function saveMeta(meta, storage = defaultStorage()) {
  const clean = {
    best: normalizeScore(meta?.best),
    muted: Boolean(meta?.muted),
    lastName: typeof meta?.lastName === "string" && meta.lastName.trim()
      ? sanitizePlayerName(meta.lastName, "")
      : "",
  };
  if (storage) {
    try {
      storage.setItem(META_KEY, JSON.stringify(clean));
    } catch {
      /* ignore quota */
    }
  }
  return clean;
}
