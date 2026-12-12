export function formatLongDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  });
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  });
}

export function estimateReadMinutes(stories: { readSeconds?: number }[]): number {
  const totalSec = stories.reduce((sum, s) => sum + (s.readSeconds ?? 20), 0);
  return Math.max(1, Math.round(totalSec / 60));
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}
