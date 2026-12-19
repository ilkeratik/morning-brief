import { TOPICS, type Story } from "../types/brief";

interface StoryCardProps {
  story: Story;
  isRead: boolean;
  isSaved: boolean;
  onMarkRead: (id: string) => void;
  onToggleSave: (id: string) => void;
  onOpenInReels: (id: string) => void;
}

export function StoryCard({
  story,
  isRead,
  isSaved,
  onMarkRead,
  onToggleSave,
  onOpenInReels
}: StoryCardProps) {
  const topicColor = TOPICS[story.topic].color;

  return (
    <article className={`story-card ${isRead ? "is-read" : ""}`}>
      <div>
        <div className="story-card-top">
          <span className="story-source">
            <span
              className={`story-read-dot ${isRead ? "is-read" : ""}`}
              style={isRead ? { borderColor: topicColor } : { background: topicColor }}
              title={isRead ? "Read" : "Unread"}
              aria-hidden="true"
            />
            {story.source}
          </span>
          <span className="mono-meta">{story.readSeconds || 20}s</span>
        </div>

        <h3 className="story-title">
          <a
            href={story.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onMarkRead(story.id)}
          >
            {story.title}
          </a>
        </h3>
        <p className="story-summary">{story.summary}</p>
      </div>

      <div className="story-card-footer">
        <a
          className="action-link"
          href={story.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => onMarkRead(story.id)}
        >
          Read ↗
        </a>
        <div className="card-actions">
          <button
            type="button"
            className="action-chip"
            onClick={() => onOpenInReels(story.id)}
            title="Open in Reels"
          >
            ▶ Reel
          </button>
          <button
            type="button"
            className={`action-chip action-chip--icon ${isSaved ? "is-saved" : ""}`}
            onClick={() => onToggleSave(story.id)}
            aria-label={isSaved ? "Remove bookmark" : "Bookmark story"}
            title={isSaved ? "Saved" : "Save story"}
          >
            {isSaved ? "★" : "☆"}
          </button>
        </div>
      </div>
    </article>
  );
}
