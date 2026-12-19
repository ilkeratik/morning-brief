import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArchiveDrawer } from "./components/ArchiveDrawer";
import { FilterBar } from "./components/FilterBar";
import { Header } from "./components/Header";
import { LeadStory } from "./components/LeadStory";
import { Masthead } from "./components/Masthead";
import { ReelsView } from "./components/ReelsView";
import { TopicSection } from "./components/TopicSection";
import { syncUrlParams, useMorningBrief } from "./hooks/useMorningBrief";
import { useTheme } from "./hooks/useTheme";
import {
  TOPIC_ORDER,
  type FilterTopic,
  type ReelsDeckMode,
  type Story,
  type TopicId,
  type ViewMode
} from "./types/brief";

interface ReelsLaunchConfig {
  deckMode: ReelsDeckMode;
  startStoryId: string | null;
  startTopic: TopicId | null;
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const {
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
  } = useMorningBrief();

  const [mode, setMode] = useState<ViewMode>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("view") === "reels" ? "reels" : "brief";
  });
  const [reelsLaunch, setReelsLaunch] = useState<ReelsLaunchConfig>({
    deckMode: "all",
    startStoryId: null,
    startTopic: null
  });
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [activeTopic, setActiveTopic] = useState<FilterTopic>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const handleToggleSave = useCallback(
    (storyId: string) => {
      const saved = toggleSave(storyId);
      showToast(saved ? "Saved for later" : "Removed from saved");
    },
    [toggleSave, showToast]
  );

  const openReels = useCallback(
    (opts: Partial<ReelsLaunchConfig> = {}) => {
      setReelsLaunch({
        deckMode: opts.deckMode ?? "all",
        startStoryId: opts.startStoryId ?? null,
        startTopic: opts.startTopic ?? null
      });
      setMode("reels");
    },
    []
  );

  const handleSelectEdition = useCallback(
    (date: string) => {
      setActiveTopic("all");
      setSearchQuery("");
      loadEdition(date);
    },
    [loadEdition]
  );

  // Sync URL query params whenever activeDate or mode changes
  useEffect(() => {
    if (!index) return;
    syncUrlParams(activeDate, index.latestDate, mode);
  }, [activeDate, index, mode]);

  // Lock background scroll when Reels or Archive drawer is open
  useEffect(() => {
    document.body.classList.toggle("scroll-locked", mode === "reels" || archiveOpen);
    return () => document.body.classList.remove("scroll-locked");
  }, [mode, archiveOpen]);

  // Global keyboard shortcuts when in Brief view
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const inInput = ["INPUT", "TEXTAREA"].includes(
        (document.activeElement as HTMLElement | null)?.tagName ?? ""
      );

      if (e.key === "Escape" && archiveOpen) {
        setArchiveOpen(false);
        return;
      }
      if (inInput || mode === "reels") return;

      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        openReels();
      } else if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        setArchiveOpen(true);
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        toggleTheme();
      } else if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [archiveOpen, mode, openReels, toggleTheme]);

  // Reading progress percentage for the current edition
  const readProgressPct = useMemo(() => {
    const stories = issue?.stories ?? [];
    if (stories.length === 0) return 0;
    const count = stories.filter((s) => readIds.has(s.id)).length;
    return Math.round((count / stories.length) * 100);
  }, [issue, readIds]);

  const leadStory = useMemo(() => {
    if (!issue || activeTopic !== "all" || searchQuery.trim()) return null;
    return issue.stories.find((s) => s.id === issue.leadId) ?? issue.stories[0] ?? null;
  }, [issue, activeTopic, searchQuery]);

  // Group filtered stories by topic in canonical order
  const groupedStories = useMemo(() => {
    const stories = issue?.stories ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = stories.filter((s) => {
      if (leadStory && s.id === leadStory.id) return false;
      if (activeTopic === "saved" && !savedIds.has(s.id)) return false;
      if (activeTopic !== "all" && activeTopic !== "saved" && s.topic !== activeTopic) {
        return false;
      }
      if (q) {
        const hay = `${s.title} ${s.summary} ${s.source} ${s.topicLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return TOPIC_ORDER.map((topicId) => ({
      topicId,
      stories: filtered.filter((s) => s.topic === topicId)
    })).filter((group) => group.stories.length > 0);
  }, [issue, leadStory, activeTopic, searchQuery, savedIds]);

  const previousIssue = useMemo(() => {
    const list = index?.issues ?? [];
    const idx = list.findIndex((item) => item.date === activeDate);
    return idx !== -1 ? list[idx + 1] ?? null : null;
  }, [index, activeDate]);

  return (
    <>
      <div className="read-progress-track" aria-hidden="true">
        <div className="read-progress-bar" style={{ width: `${readProgressPct}%` }} />
      </div>

      <Header
        mode={mode}
        theme={theme}
        archiveCount={index?.issues.length ?? 0}
        onOpenArchive={() => setArchiveOpen(true)}
        onChangeMode={(nextMode) => (nextMode === "reels" ? openReels() : setMode("brief"))}
        onToggleTheme={toggleTheme}
      />

      <main className="container brief-main">
        <Masthead
          issue={issue}
          readIds={readIds}
          onStartReels={() => openReels({ deckMode: "all" })}
          onStartTop5={() => openReels({ deckMode: "top5" })}
          onOpenStoryInReels={(storyId) => openReels({ deckMode: "all", startStoryId: storyId })}
        />

        {issue && (
          <FilterBar
            stories={issue.stories}
            savedIds={savedIds}
            activeTopic={activeTopic}
            searchQuery={searchQuery}
            searchInputRef={searchInputRef}
            onSelectTopic={setActiveTopic}
            onSearchChange={setSearchQuery}
          />
        )}

        {loading && (
          <div className="status-banner" role="status">
            Loading morning edition…
          </div>
        )}

        {error && (
          <div className="status-banner" role="alert">
            Unable to load edition: {error}
          </div>
        )}

        {leadStory && (
          <LeadStory
            story={leadStory}
            isSaved={savedIds.has(leadStory.id)}
            onMarkRead={markRead}
            onToggleSave={handleToggleSave}
            onOpenInReels={(id) => openReels({ deckMode: "all", startStoryId: id })}
          />
        )}

        {issue && (
          <section className="stories-container" aria-label="Daily stories">
            {groupedStories.length === 0 ? (
              <div className="status-banner">
                No stories match this filter. Try switching topics or clearing your search.
              </div>
            ) : (
              groupedStories.map(({ topicId, stories }: { topicId: TopicId; stories: Story[] }) => (
                <TopicSection
                  key={topicId}
                  topicId={topicId}
                  stories={stories}
                  readIds={readIds}
                  savedIds={savedIds}
                  onMarkRead={markRead}
                  onToggleSave={handleToggleSave}
                  onOpenInReels={(storyId) => openReels({ deckMode: "all", startStoryId: storyId })}
                  onSwipeTopic={(topic) => openReels({ deckMode: "all", startTopic: topic })}
                />
              ))
            )}
          </section>
        )}

        <footer className="site-footer">
          <div className="footer-rule" />
          <div className="footer-inner">
            <div>
              <p className="footer-brand">The Morning Brief</p>
              <p className="footer-note">
                Built with React + TypeScript. Updated automatically every morning at 06:00 UTC.
              </p>
            </div>
            <div className="footer-links">
              <span className="mono-meta">
                Shortcuts: <kbd>R</kbd> Reels · <kbd>A</kbd> Archive · <kbd>T</kbd> Theme ·{" "}
                <kbd>/</kbd> Search
              </span>
            </div>
          </div>
        </footer>
      </main>

      {mode === "reels" && issue && (
        <ReelsView
          issue={issue}
          previousIssue={previousIssue}
          initialDeckMode={reelsLaunch.deckMode}
          startStoryId={reelsLaunch.startStoryId}
          startTopic={reelsLaunch.startTopic}
          readIds={readIds}
          savedIds={savedIds}
          onMarkRead={markRead}
          onToggleSave={handleToggleSave}
          onSelectPreviousEdition={handleSelectEdition}
          onShowToast={showToast}
          onClose={() => setMode("brief")}
        />
      )}

      <ArchiveDrawer
        isOpen={archiveOpen}
        issues={index?.issues ?? []}
        activeDate={activeDate}
        onSelectDate={handleSelectEdition}
        onClose={() => setArchiveOpen(false)}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
