import { TOPICS, type Story } from "../types/brief";

interface LeadStoryProps {
  story: Story;
  isSaved: boolean;
  onMarkRead: (id: string) => void;
  onToggleSave: (id: string) => void;
  onOpenInReels: (id: string) => void;
}

export function LeadStory({
  story,
  isSaved,
  onMarkRead,
  onToggleSave,
  onOpenInReels
}: LeadStoryProps) {
  const meta = TOPICS[story.topic];

  return (
    <section className="lead-section" aria-label="Lead story">
      <article className="lead-card">
        <div>
          <div className="lead-kicker">
            <span className="topic-dot" style={{ background: meta.color }} />
            <span className="lead-kicker-label">The Lead · {meta.label}</span>
          </div>
          <h2 className="lead-title">
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onMarkRead(story.id)}
            >
              {story.title}
            </a>
          </h2>
          <p className="lead-summary">{story.summary}</p>
        </div>

        <div className="lead-aside">
          {story.takeaway && !/^(Reported|Covered) by /i.test(story.takeaway) && (
            <p className="lead-takeaway">{story.takeaway}</p>
          )}
          <div className="lead-meta mono-meta">
            <span>{story.source}</span>
            <span>·</span>
            <span>{story.readSeconds || 20}s read</span>
          </div>
          <div className="card-actions">
            <a
              className="action-link"
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onMarkRead(story.id)}
            >
              Read source ↗
            </a>
            <button
              type="button"
              className="action-chip"
              onClick={() => onOpenInReels(story.id)}
            >
              ▶ Reel
            </button>
            <button
              type="button"
              className={`action-chip ${isSaved ? "is-saved" : ""}`}
              onClick={() => onToggleSave(story.id)}
            >
              {isSaved ? "★ Saved" : "☆ Save"}
            </button>
          </div>
        </div>
      </article>
    </section>
  );
}
