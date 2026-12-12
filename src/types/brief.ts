export type TopicId = "tech-ai" | "world" | "markets" | "science" | "design";

export type FilterTopic = "all" | "saved" | TopicId;

export type ViewMode = "brief" | "reels";

export type ReelsDeckMode = "all" | "top5" | "unread" | "saved";

export interface Story {
  id: string;
  topic: TopicId;
  topicLabel: string;
  title: string;
  summary: string;
  takeaway?: string;
  source: string;
  url: string;
  publishedAt: string;
  readSeconds: number;
  featured: boolean;
  manual: boolean;
}

export interface Issue {
  date: string;
  edition: number;
  generatedAt: string;
  greeting: string;
  leadId: string;
  stories: Story[];
}

export interface ArchiveSummary {
  date: string;
  edition: number;
  leadTitle: string;
  storyCount: number;
  readMinutes: number;
  topics: TopicId[];
}

export interface ArchiveIndex {
  siteTitle: string;
  updatedAt: string;
  latestDate: string | null;
  issues: ArchiveSummary[];
}

export interface TopicMeta {
  id: TopicId;
  label: string;
  short: string;
  color: string;
}

export const TOPICS: Record<TopicId, TopicMeta> = {
  "tech-ai": { id: "tech-ai", label: "Tech & AI", short: "Tech & AI", color: "var(--topic-tech)" },
  world: { id: "world", label: "World & Geopolitics", short: "World", color: "var(--topic-world)" },
  markets: { id: "markets", label: "Business & Markets", short: "Markets", color: "var(--topic-markets)" },
  science: { id: "science", label: "Science & Space", short: "Science", color: "var(--topic-science)" },
  design: { id: "design", label: "Design & Culture", short: "Design", color: "var(--topic-design)" }
};

export const TOPIC_ORDER: TopicId[] = ["tech-ai", "world", "markets", "science", "design"];
