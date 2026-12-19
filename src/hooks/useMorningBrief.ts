import { useCallback, useEffect, useRef, useState } from "react";
import type { ArchiveIndex, Issue, ViewMode } from "../types/brief";
import { formatShortDate } from "../utils/format";

const READ_KEY = "mb_read_ids_v1";
const SAVED_KEY = "mb_saved_ids_v1";

function loadIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function persistIdSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...set].slice(-500)));
  } catch {
    // Ignore storage quota errors
  }
}

function getDateFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const date = params.get("date");
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

export function syncUrlParams(date: string | null, latestDate: string | null, mode: ViewMode) {
  const url = new URL(window.location.href);
  if (date && latestDate && date !== latestDate) {
    url.searchParams.set("date", date);
  } else {
    url.searchParams.delete("date");
  }
  if (mode === "reels") {
    url.searchParams.set("view", "reels");
  } else {
    url.searchParams.delete("view");
  }
  window.history.replaceState({}, "", url.toString());
}

/**
 * Loads the archive index and active daily edition, caches loaded issues in memory,
 * and persists read/saved story IDs in localStorage.
 */
export function useMorningBrief() {
  const [index, setIndex] = useState<ArchiveIndex | null>(null);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [activeDate, setActiveDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [readIds, setReadIds] = useState<Set<string>>(() => loadIdSet(READ_KEY));
  const [savedIds, setSavedIds] = useState<Set<string>>(() => loadIdSet(SAVED_KEY));
  const issueCache = useRef<Map<string, Issue>>(new Map());

  const loadEdition = useCallback(async (date: string) => {
    setLoading(true);
    setError(null);
    try {
      let data = issueCache.current.get(date);
      if (!data) {
        const res = await fetch(`./data/issues/${date}.json`);
        if (!res.ok) throw new Error(`Could not load edition for ${date}`);
        data = (await res.json()) as Issue;
        issueCache.current.set(date, data);
      }
      setIssue(data);
      setActiveDate(date);
      document.title = `The Morning Brief — ${formatShortDate(data.date)}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load edition");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const [indexRes, liveRes] = await Promise.all([
          fetch(`./data/index.json?v=${Date.now()}`),
          fetch(`./api/brief`).catch(() => null)
        ]);
        if (!indexRes.ok) throw new Error(`Could not load archive index (${indexRes.status})`);
        const idx = (await indexRes.json()) as ArchiveIndex;

        // If Vercel's live /api/brief endpoint returns a newer date than the static archive,
        // prepend it seamlessly so every morning is always fresh automatically.
        if (liveRes && liveRes.ok) {
          try {
            const liveIssue = (await liveRes.json()) as Issue;
            if (liveIssue?.date && Array.isArray(liveIssue.stories) && liveIssue.stories.length > 0) {
              const exists = idx.issues.some((i) => i.date === liveIssue.date);
              if (!exists) {
                const nextEdition = idx.issues.length + 1;
                liveIssue.edition = nextEdition;
                const lead =
                  liveIssue.stories.find((s) => s.id === liveIssue.leadId) || liveIssue.stories[0];
                const totalSec = liveIssue.stories.reduce((a, s) => a + (s.readSeconds || 20), 0);
                idx.issues.unshift({
                  date: liveIssue.date,
                  edition: nextEdition,
                  leadTitle: lead?.title || "Daily Morning Brief",
                  storyCount: liveIssue.stories.length,
                  readMinutes: Math.max(1, Math.round(totalSec / 60)),
                  topics: [...new Set(liveIssue.stories.map((s) => s.topic))]
                });
                idx.latestDate = liveIssue.date;
                issueCache.current.set(liveIssue.date, liveIssue);
              }
            }
          } catch {
            // Fall back cleanly to static archive if /api/brief returns non-JSON
          }
        }

        if (cancelled) return;
        setIndex(idx);

        const requested = getDateFromUrl();
        const validRequested = idx.issues.some((i) => i.date === requested);
        const targetDate = validRequested && requested ? requested : idx.latestDate;

        if (!targetDate) {
          setError("No morning editions published yet.");
          setLoading(false);
          return;
        }
        await loadEdition(targetDate);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to initialize app");
          setLoading(false);
        }
      }
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadEdition]);

  const markRead = useCallback((storyId: string) => {
    setReadIds((prev) => {
      if (prev.has(storyId)) return prev;
      const next = new Set(prev);
      next.add(storyId);
      persistIdSet(READ_KEY, next);
      return next;
    });
  }, []);

  const toggleSave = useCallback((storyId: string): boolean => {
    let nowSaved = false;
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(storyId)) {
        next.delete(storyId);
        nowSaved = false;
      } else {
        next.add(storyId);
        nowSaved = true;
      }
      persistIdSet(SAVED_KEY, next);
      return next;
    });
    return nowSaved;
  }, []);

  return {
    index,
    issue,
    activeDate,
    loading,
    error,
    readIds,
    savedIds,
    loadEdition,
    markRead,
    toggleSave
  };
}
