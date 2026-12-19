import { useMemo, useState, type CSSProperties, type MouseEvent } from "react";
import { TOPIC_ORDER, TOPICS, type Issue, type Story } from "../types/brief";
import { estimateReadMinutes, formatLongDate, pad2 } from "../utils/format";

interface MastheadProps {
  issue: Issue | null;
  readIds: Set<string>;
  onStartReels: () => void;
  onStartTop5: () => void;
  onOpenStoryInReels: (storyId: string) => void;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Late night edition";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function Masthead({
  issue,
  readIds,
  onStartReels,
  onStartTop5,
  onOpenStoryInReels
}: MastheadProps) {
  const [spotlight, setSpotlight] = useState({ x: 72, y: 45, active: false });

  const storyCount = issue?.stories.length ?? 0;
  const readMinutes = issue ? estimateReadMinutes(issue.stories) : 0;
  const readCount = useMemo(() => {
    if (!issue) return 0;
    return issue.stories.filter((s) => readIds.has(s.id)).length;
  }, [issue, readIds]);
  const readPct = storyCount > 0 ? Math.round((readCount / storyCount) * 100) : 0;

  // Pick 3 distinct-topic stories (excluding the lead so we don't duplicate it right above The Lead)
  const previewStories = useMemo<Story[]>(() => {
    if (!issue || issue.stories.length === 0) return [];
    const picked: Story[] = [];
    const seenTopics = new Set<string>();
    const candidates = issue.stories.filter((s) => s.id !== issue.leadId);
    for (const s of candidates.length >= 3 ? candidates : issue.stories) {
      if (!seenTopics.has(s.topic)) {
        seenTopics.add(s.topic);
        picked.push(s);
      }
      if (picked.length === 3) break;
    }
    return picked;
  }, [issue]);

  function handleMouseMove(e: MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setSpotlight({ x, y, active: true });
  }

  return (
    <section
      className={`masthead ${spotlight.active ? "has-spotlight" : ""}`}
      aria-label="Edition header"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setSpotlight((s) => ({ ...s, active: false }))}
      style={
        {
          "--hx": `${spotlight.x.toFixed(1)}%`,
          "--hy": `${spotlight.y.toFixed(1)}%`
        } as CSSProperties
      }
    >
      <div className="masthead-rule-top" />

      <div className="masthead-meta-row">
        <span className="mono-meta masthead-live-edition">
          <span className="live-dot" aria-hidden="true" />
          EDITION #{pad2(issue?.edition ?? 1)}
        </span>
        <span className="mono-meta">
          {issue ? formatLongDate(issue.date).toUpperCase() : "LOADING EDITION…"}
        </span>
        <span className="mono-meta">
          {storyCount} STORIES · ~{readMinutes} MIN READ
        </span>
      </div>

      <div className="hero-grid">
        {/* Left: Editorial Headline + Tactile Briefing Launchers */}
        <div className="hero-copy">
          <p className="hero-greeting">
            <span className="hero-greeting-label">{getTimeGreeting()}</span>
            <span className="hero-greeting-sep" aria-hidden="true">—</span>
            <span className="hero-greeting-note">your daily briefing is fresh off the press.</span>
          </p>

          <h1 className="masthead-title">
            The Morning <em className="masthead-title-italic">Brief</em>
            <span className="masthead-period" aria-hidden="true">.</span>
          </h1>

          <p className="masthead-subtitle">
            Every morning’s signal across five beats, distilled so you can read calmly or swipe through the highlights before your coffee cools.
          </p>

          <div className="hero-launchers">
            <button type="button" className="launcher-card launcher-card--primary" onClick={onStartReels}>
              <div className="launcher-progress-deco" aria-hidden="true">
                <span className="is-on" />
                <span className="is-on" />
                <span />
                <span />
              </div>
              <div className="launcher-top">
                <span className="launcher-icon" aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="6 4 20 12 6 20 6 4" />
                  </svg>
                </span>
                <span className="launcher-arrow" aria-hidden="true">→</span>
              </div>
              <div className="launcher-body">
                <span className="launcher-title">Rapid Reels</span>
                <span className="launcher-meta">{storyCount} swipeable cards</span>
              </div>
            </button>

            <button type="button" className="launcher-card launcher-card--secondary" onClick={onStartTop5}>
              <div className="launcher-dots" aria-hidden="true">
                {TOPIC_ORDER.map((topicId) => (
                  <span
                    key={topicId}
                    className="launcher-dot"
                    style={{ background: TOPICS[topicId].color }}
                  />
                ))}
              </div>
              <div className="launcher-top launcher-top--end">
                <span className="launcher-arrow" aria-hidden="true">→</span>
              </div>
              <div className="launcher-body">
                <span className="launcher-title">60s Top 5</span>
                <span className="launcher-meta">5 lead stories</span>
              </div>
            </button>
          </div>
        </div>

        {/* Right: Interactive Fanned Preview Deck of Today's Real Stories */}
        <div className="hero-deck-col" aria-label="Interactive story preview stack">
          <div className="preview-deck">
            {previewStories.map((story, idx) => {
              const meta = TOPICS[story.topic];
              return (
                <button
                  key={story.id}
                  type="button"
                  className={`preview-card preview-card--${idx}`}
                  onClick={() => onOpenStoryInReels(story.id)}
                  title={`Open in Reels: ${story.title}`}
                >
                  <div className="preview-card-head">
                    <span className="preview-topic">
                      <span className="topic-dot" style={{ background: meta.color }} />
                      {meta.short}
                    </span>
                    <span className="preview-time">{story.readSeconds || 20}s</span>
                  </div>
                  <span className="preview-title">{story.title}</span>
                  <div className="preview-card-foot">
                    <span className="preview-source">{story.source}</span>
                    <span className="preview-cta">Swipe ↗</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="hero-progress-pill" role="status" aria-live="polite">
            <div className="hero-progress-text">
              <span>
                {readCount === 0
                  ? "Fresh edition ready"
                  : readCount >= storyCount
                    ? "All caught up for today"
                    : `${readCount} of ${storyCount} read`}
              </span>
              <span className="hero-progress-pct">{readPct}%</span>
            </div>
            <div className="hero-progress-track">
              <div className="hero-progress-fill" style={{ width: `${readPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="masthead-rule-bottom" />
    </section>
  );
}
