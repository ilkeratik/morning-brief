import { TOPICS, type Story, type TopicId } from "../types/brief";
import { StoryCard } from "./StoryCard";

interface TopicSectionProps {
  topicId: TopicId;
  stories: Story[];
  readIds: Set<string>;
  savedIds: Set<string>;
  onMarkRead: (id: string) => void;
  onToggleSave: (id: string) => void;
  onOpenInReels: (storyId: string) => void;
  onSwipeTopic: (topicId: TopicId) => void;
}

export function TopicSection({
  topicId,
  stories,
  readIds,
  savedIds,
  onMarkRead,
  onToggleSave,
  onOpenInReels,
  onSwipeTopic
}: TopicSectionProps) {
  const meta = TOPICS[topicId];

  return (
    <div className="topic-section" id={`section-${topicId}`}>
      <div className="topic-section-header">
        <div className="topic-section-title-wrap">
          <span
            className="topic-dot"
            style={{ background: meta.color, width: 9, height: 9 }}
          />
          <h2 className="topic-section-title">{meta.label}</h2>
        </div>
        <button
          type="button"
          className="action-chip"
          onClick={() => onSwipeTopic(topicId)}
        >
          Swipe {meta.short} ▶
        </button>
      </div>

      <div className={`story-grid ${stories.length >= 3 && stories.length % 3 === 0 ? "story-grid--three" : ""}`}>
        {stories.map((story) => (
          <StoryCard
            key={story.id}
            story={story}
            isRead={readIds.has(story.id)}
            isSaved={savedIds.has(story.id)}
            onMarkRead={onMarkRead}
            onToggleSave={onToggleSave}
            onOpenInReels={onOpenInReels}
          />
        ))}
      </div>
    </div>
  );
}
