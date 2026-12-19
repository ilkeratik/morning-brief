import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  TOPICS,
  type ArchiveSummary,
  type Issue,
  type ReelsDeckMode,
  type Story,
  type TopicId
} from "../types/brief";
import { formatShortDate, pad2 } from "../utils/format";

interface ReelsViewProps {
  issue: Issue;
  previousIssue: ArchiveSummary | null;
  initialDeckMode: ReelsDeckMode;
  startStoryId: string | null;
  startTopic: TopicId | null;
  readIds: Set<string>;
  savedIds: Set<string>;
  onMarkRead: (id: string) => void;
  onToggleSave: (id: string) => void;
  onSelectPreviousEdition: (date: string) => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

const DECK_OPTIONS: { id: ReelsDeckMode; label: string; title?: string }[] = [
  { id: "all", label: "All" },
  { id: "top5", label: "Top 5", title: "1 lead story per topic" },
  { id: "unread", label: "Unread" },
  { id: "saved", label: "Saved" }
];

const AUTO_SPEEDS = [0, 6, 10] as const;

export function ReelsView({
  issue,
  previousIssue,
  initialDeckMode,
  startStoryId,
  startTopic,
  readIds,
  savedIds,
  onMarkRead,
  onToggleSave,
  onSelectPreviousEdition,
  onShowToast,
  onClose
}: ReelsViewProps) {
  const [deckMode, setDeckMode] = useState<ReelsDeckMode>(initialDeckMode);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [autoSeconds, setAutoSeconds] = useState<(typeof AUTO_SPEEDS)[number]>(0);
  const [isPaused, setIsPaused] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const wheelLockRef = useRef(false);

  // Build the active deck of stories based on the selected speed filter
  const deck = useMemo<Story[]>(() => {
    if (deckMode === "top5") {
      const seen = new Set<TopicId>();
      return issue.stories.filter((s) => {
        if (seen.has(s.topic)) return false;
        seen.add(s.topic);
        return true;
      });
    }
    if (deckMode === "unread") {
      return issue.stories.filter((s) => !readIds.has(s.id));
    }
    if (deckMode === "saved") {
      return issue.stories.filter((s) => savedIds.has(s.id));
    }
    return issue.stories;
  }, [issue.stories, deckMode, readIds, savedIds]);

  // First index of each topic for the Bottom Topic Jump Dock
  const topicJumpList = useMemo(() => {
    const map = new Map<TopicId, { firstIdx: number; count: number }>();
    deck.forEach((story, idx) => {
      const entry = map.get(story.topic);
      if (!entry) {
        map.set(story.topic, { firstIdx: idx, count: 1 });
      } else {
        entry.count += 1;
      }
    });
    return [...map.entries()];
  }, [deck]);

  const jumpTo = useCallback(
    (targetIdx: number, smooth = true) => {
      const clamped = Math.max(0, Math.min(targetIdx, deck.length));
      setCurrentIndex(clamped);
      const slide = trackRef.current?.querySelector<HTMLElement>(
        `[data-slide-index="${clamped}"]`
      );
      slide?.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" });
    },
    [deck.length]
  );

  const skipToNextTopic = useCallback(() => {
    const current = deck[currentIndex];
    if (!current) return;
    const nextIdx = deck.findIndex((s, i) => i > currentIndex && s.topic !== current.topic);
    jumpTo(nextIdx !== -1 ? nextIdx : deck.length, true);
  }, [deck, currentIndex, jumpTo]);

  // Position to initial story or topic on open
  useEffect(() => {
    let idx = 0;
    if (startStoryId) {
      const found = deck.findIndex((s) => s.id === startStoryId);
      if (found !== -1) idx = found;
    } else if (startTopic) {
      const found = deck.findIndex((s) => s.topic === startTopic);
      if (found !== -1) idx = found;
    }
    jumpTo(idx, false);
    trackRef.current?.focus({ preventScroll: true });
    // Only run on initial mount or when edition changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issue.date]);

  // Mark active story as read whenever currentIndex changes
  useEffect(() => {
    const active = deck[currentIndex];
    if (active) onMarkRead(active.id);
  }, [deck, currentIndex, onMarkRead]);

  // Auto-advance timer (pauses on pointer hold)
  useEffect(() => {
    if (autoSeconds <= 0 || isPaused || currentIndex >= deck.length) return;
    const timer = window.setTimeout(() => {
      jumpTo(currentIndex + 1, true);
    }, autoSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [autoSeconds, isPaused, currentIndex, deck.length, jumpTo]);

  // Desktop wheel stepping with cooldown so 1 flick = 1 story
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      if (Math.abs(e.deltaY) < 18) return;
      e.preventDefault();
      if (wheelLockRef.current) return;
      wheelLockRef.current = true;
      jumpTo(currentIndex + (e.deltaY > 0 ? 1 : -1), true);
      window.setTimeout(() => {
        wheelLockRef.current = false;
      }, 280);
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [currentIndex, jumpTo]);

  // Keyboard navigation inside Reels
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown" || e.key === "j" || e.key === "J" || e.key === " ") {
        e.preventDefault();
        jumpTo(currentIndex + 1, true);
      } else if (e.key === "ArrowUp" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        jumpTo(currentIndex - 1, true);
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        skipToNextTopic();
      } else if (e.key === "s" || e.key === "S") {
        const cur = deck[currentIndex];
        if (cur) onToggleSave(cur.id);
      } else if (e.key === "o" || e.key === "O" || e.key === "Enter") {
        const cur = deck[currentIndex];
        if (cur) {
          onMarkRead(cur.id);
          window.open(cur.url, "_blank", "noopener,noreferrer");
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, deck, jumpTo, skipToNextTopic, onToggleSave, onMarkRead, onClose]);

  // Sync currentIndex after touch scroll settles
  const scrollTimerRef = useRef<number | null>(null);
  function handleTrackScroll() {
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      const el = trackRef.current;
      if (!el) return;
      const slideHeight = el.clientHeight || window.innerHeight;
      const idx = Math.round(el.scrollTop / slideHeight);
      if (idx !== currentIndex) setCurrentIndex(idx);
    }, 65);
  }

  async function handleShare(story: Story) {
    if (navigator.share) {
      try {
        await navigator.share({ title: story.title, url: story.url });
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(story.url);
      onShowToast("Link copied to clipboard");
    } catch {
      onShowToast("Link ready in browser");
    }
  }

  function cycleAutoSpeed() {
    const next = AUTO_SPEEDS[(AUTO_SPEEDS.indexOf(autoSeconds) + 1) % AUTO_SPEEDS.length];
    setAutoSeconds(next);
  }

  function switchDeck(nextMode: ReelsDeckMode) {
    setDeckMode(nextMode);
    setCurrentIndex(0);
    window.requestAnimationFrame(() => {
      trackRef.current?.scrollTo({ top: 0, behavior: "instant" });
    });
  }

  const activeStory = deck[currentIndex] ?? null;
  const counterLabel =
    deck.length === 0
      ? "00 / 00"
      : currentIndex >= deck.length
        ? `DONE · ${pad2(deck.length)}`
        : `${pad2(currentIndex + 1)} / ${pad2(deck.length)}`;

  return (
    <section
      className={`reels-overlay ${isPaused ? "is-paused" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Rapid Reels news view"
    >
      {/* Top Progress Rail + Controls */}
      <div className="reels-chrome-top">
        <div className="reels-progress-rail" role="tablist" aria-label="Jump to story">
          {deck.map((story, idx) => {
            const isPast = idx < currentIndex;
            const isCurrent = idx === currentIndex;
            const isAuto = isCurrent && autoSeconds > 0;
            return (
              <button
                key={`${deckMode}-${story.id}-${isCurrent ? autoSeconds : 0}`}
                type="button"
                className={`reels-seg ${isPast ? "is-past" : ""} ${isCurrent ? "is-current" : ""} ${isAuto ? "is-auto" : ""}`}
                style={{ "--auto-duration": `${autoSeconds}s` } as CSSProperties}
                onClick={() => jumpTo(idx, true)}
                aria-label={`Jump to story ${idx + 1}: ${story.title}`}
                title={story.title}
              >
                <span className="reels-seg-fill" />
              </button>
            );
          })}
        </div>

        <div className="reels-topbar">
          <div className="reels-topbar-left">
            <button
              type="button"
              className="reels-pill-btn"
              onClick={onClose}
              aria-label="Exit Reels view"
              title="Return to Brief (Esc)"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              <span>Brief</span>
            </button>
            <span className="reels-counter mono-meta">{counterLabel}</span>
          </div>

          <div className="reels-deck-modes" role="group" aria-label="Reels speed filter">
            {DECK_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`reels-mode-pill ${deckMode === opt.id ? "is-active" : ""}`}
                title={opt.title}
                onClick={() => switchDeck(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="reels-topbar-right">
            <button
              type="button"
              className={`reels-pill-btn ${autoSeconds > 0 ? "is-active" : ""}`}
              onClick={cycleAutoSpeed}
              title="Auto-advance timer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              <span>{autoSeconds === 0 ? "Auto: Off" : `Auto: ${autoSeconds}s`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Vertical Scroll-Snap Feed */}
      <div
        ref={trackRef}
        className="reels-track"
        tabIndex={0}
        aria-live="polite"
        onScroll={handleTrackScroll}
        onPointerDown={() => autoSeconds > 0 && setIsPaused(true)}
        onPointerUp={() => setIsPaused(false)}
        onPointerCancel={() => setIsPaused(false)}
      >
        {deck.length === 0 ? (
          <div className="reel-slide">
            <article className="reel-card reel-end-card">
              <span className="mono-meta">EMPTY DECK</span>
              <h2 className="reel-end-title">Nothing left in "{deckMode}"</h2>
              <p className="reel-summary">
                Switch back to All stories or Top 5 to continue reading today's edition.
              </p>
              <div className="reel-end-actions">
                <button
                  type="button"
                  className="reel-primary-link"
                  onClick={() => switchDeck("all")}
                >
                  Show All Stories
                </button>
                <button type="button" className="reel-icon-btn" onClick={onClose}>
                  Return to Brief
                </button>
              </div>
            </article>
          </div>
        ) : (
          <>
            {deck.map((story, idx) => {
              const meta = TOPICS[story.topic];
              const isSaved = savedIds.has(story.id);
              const hasNextTopic = deck.slice(idx + 1).some((n) => n.topic !== story.topic);

              return (
                <div key={story.id} className="reel-slide" data-slide-index={idx}>
                  <article className="reel-card">
                    <div className="reel-card-header">
                      <span className="reel-topic-badge">
                        <span className="topic-dot" style={{ background: meta.color }} />
                        <span>{meta.label}</span>
                      </span>
                      <span className="reel-meta-right">
                        {story.source} · {story.readSeconds || 20}s
                      </span>
                    </div>

                    <h2 className="reel-title">{story.title}</h2>
                    <p className="reel-summary">{story.summary}</p>
                    {story.takeaway && !/^(Reported|Covered) by /i.test(story.takeaway) && (
                      <p className="reel-takeaway">{story.takeaway}</p>
                    )}

                    <div className="reel-actions">
                      <a
                        className="reel-primary-link"
                        href={story.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkRead(story.id)}
                      >
                        Read Original ↗
                      </a>
                      <div className="reel-action-group">
                        <button
                          type="button"
                          className={`reel-icon-btn ${isSaved ? "is-saved" : ""}`}
                          onClick={() => onToggleSave(story.id)}
                        >
                          {isSaved ? "★ Saved" : "☆ Save"}
                        </button>
                        <button
                          type="button"
                          className="reel-icon-btn"
                          onClick={() => handleShare(story)}
                        >
                          Share
                        </button>
                        {hasNextTopic && (
                          <button
                            type="button"
                            className="reel-icon-btn"
                            onClick={skipToNextTopic}
                            title={`Skip remaining ${meta.short} stories`}
                          >
                            Skip Topic ⏭
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                </div>
              );
            })}

            {/* Caught-Up End Slide */}
            <div className="reel-slide" data-slide-index={deck.length}>
              <article className="reel-card reel-end-card">
                <span className="mono-meta">ALL CAUGHT UP</span>
                <h2 className="reel-end-title">You finished today's brief.</h2>
                <p className="reel-summary">
                  {deck.length} stories reviewed from {formatShortDate(issue.date)}. Saved
                  stories stay bookmarked in your browser.
                </p>
                <div className="reel-end-actions">
                  <button type="button" className="reel-primary-link" onClick={onClose}>
                    Back to Editorial Brief
                  </button>
                  {previousIssue && (
                    <button
                      type="button"
                      className="reel-icon-btn"
                      onClick={() => onSelectPreviousEdition(previousIssue.date)}
                    >
                      Read {formatShortDate(previousIssue.date)} →
                    </button>
                  )}
                  <button
                    type="button"
                    className="reel-icon-btn"
                    onClick={() => jumpTo(0, true)}
                  >
                    Replay
                  </button>
                </div>
              </article>
            </div>
          </>
        )}
      </div>

      {/* Desktop Right-Side Quick Controls */}
      <div className="reels-side-nav" aria-label="Reel navigation">
        <button
          type="button"
          className="reels-nav-circle"
          onClick={() => jumpTo(currentIndex - 1, true)}
          disabled={currentIndex === 0}
          aria-label="Previous story"
          title="Previous (↑ / K)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m18 15-6-6-6 6" />
          </svg>
        </button>
        <button
          type="button"
          className="reels-nav-circle"
          onClick={() => jumpTo(currentIndex + 1, true)}
          disabled={currentIndex >= deck.length}
          aria-label="Next story"
          title="Next (↓ / J / Space)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
        <button
          type="button"
          className="reels-nav-circle"
          onClick={skipToNextTopic}
          disabled={currentIndex >= deck.length}
          aria-label="Skip to next topic"
          title="Skip to next topic (N)"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="5 4 15 12 5 20 5 4" />
            <line x1="19" y1="5" x2="19" y2="19" />
          </svg>
        </button>
      </div>

      {/* Bottom Topic Jump Dock */}
      <div className="reels-chrome-bottom">
        <div className="reels-topic-dock" role="navigation" aria-label="Jump to topic">
          {topicJumpList.map(([topicId, info]) => {
            const meta = TOPICS[topicId];
            const isActive = activeStory?.topic === topicId;
            return (
              <button
                key={topicId}
                type="button"
                className={`reels-dock-pill ${isActive ? "is-active" : ""}`}
                onClick={() => jumpTo(info.firstIdx, true)}
              >
                <span className="topic-dot" style={{ background: meta.color }} />
                <span>{meta.short}</span>
                <span style={{ opacity: 0.6 }}>{info.count}</span>
              </button>
            );
          })}
        </div>

        <div className="reels-shortcuts-hint mono-meta">
          Swipe or <kbd>↑</kbd>
          <kbd>↓</kbd> · <kbd>N</kbd> Next Topic · <kbd>S</kbd> Save · <kbd>O</kbd> Open ·{" "}
          <kbd>Esc</kbd> Exit
        </div>
      </div>
    </section>
  );
}
