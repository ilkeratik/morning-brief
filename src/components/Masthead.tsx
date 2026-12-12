import type { Issue } from "../types/brief";
import { estimateReadMinutes, formatLongDate, pad2 } from "../utils/format";

interface MastheadProps {
  issue: Issue | null;
  onStartReels: () => void;
  onStartTop5: () => void;
}

export function Masthead({ issue, onStartReels, onStartTop5 }: MastheadProps) {
  const storyCount = issue?.stories.length ?? 0;
  const readMinutes = issue ? estimateReadMinutes(issue.stories) : 0;

  return (
    <section className="masthead" aria-label="Edition header">
      <div className="masthead-rule-top" />
      <div className="masthead-meta-row">
        <span className="mono-meta">EDITION #{pad2(issue?.edition ?? 1)}</span>
        <span className="mono-meta">
          {issue ? formatLongDate(issue.date).toUpperCase() : "LOADING EDITION…"}
        </span>
        <span className="mono-meta">
          {storyCount} STORIES · ~{readMinutes} MIN READ
        </span>
      </div>

      <h1 className="masthead-title">The Morning Brief</h1>
      <p className="masthead-subtitle">
        Five beats, distilled for a calm five-minute read — or launch Reels to breeze through in sixty seconds.
      </p>

      <div className="masthead-actions">
        <button type="button" className="btn-primary" onClick={onStartReels}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="6 4 20 12 6 20 6 4" />
          </svg>
          <span>Start Rapid Reels</span>
        </button>
        <button type="button" className="btn-secondary" onClick={onStartTop5}>
          <span>60s Top-5 Briefing</span>
        </button>
      </div>
      <div className="masthead-rule-bottom" />
    </section>
  );
}
