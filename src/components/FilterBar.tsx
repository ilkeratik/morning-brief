import type { RefObject } from "react";
import { TOPIC_ORDER, TOPICS, type FilterTopic, type Story } from "../types/brief";

interface FilterBarProps {
  stories: Story[];
  savedIds: Set<string>;
  activeTopic: FilterTopic;
  searchQuery: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSelectTopic: (topic: FilterTopic) => void;
  onSearchChange: (value: string) => void;
}

export function FilterBar({
  stories,
  savedIds,
  activeTopic,
  searchQuery,
  searchInputRef,
  onSelectTopic,
  onSearchChange
}: FilterBarProps) {
  const counts = stories.reduce<Record<string, number>>((acc, s) => {
    acc[s.topic] = (acc[s.topic] ?? 0) + 1;
    return acc;
  }, {});

  const savedInIssue = stories.filter((s) => savedIds.has(s.id)).length;

  return (
    <section className="controls-bar" aria-label="Filter stories">
      <div className="topic-filters" role="group" aria-label="Filter by topic">
        <button
          type="button"
          className={`topic-pill ${activeTopic === "all" ? "is-active" : ""}`}
          onClick={() => onSelectTopic("all")}
        >
          <span>All</span>
          <span>{stories.length}</span>
        </button>

        {TOPIC_ORDER.filter((id) => counts[id] > 0).map((topicId) => {
          const meta = TOPICS[topicId];
          return (
            <button
              key={topicId}
              type="button"
              className={`topic-pill ${activeTopic === topicId ? "is-active" : ""}`}
              onClick={() => onSelectTopic(topicId)}
            >
              <span className="topic-dot" style={{ background: meta.color }} />
              <span>{meta.short}</span>
              <span>{counts[topicId]}</span>
            </button>
          );
        })}

        <button
          type="button"
          className={`topic-pill ${activeTopic === "saved" ? "is-active" : ""}`}
          onClick={() => onSelectTopic("saved")}
        >
          <span>Saved</span>
          <span>{savedInIssue}</span>
        </button>
      </div>

      <div className="search-wrap">
        <svg className="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          ref={searchInputRef}
          type="search"
          className="search-input"
          placeholder="Search edition…"
          aria-label="Search stories in this edition"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
    </section>
  );
}
