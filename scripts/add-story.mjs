#!/usr/bin/env node
/**
 * Manually add a curated story to a specific day's Morning Brief edition.
 * Stories added with this tool are marked `manual: true` so the automated
 * daily RSS fetcher preserves them.
 *
 * Usage:
 *   node scripts/add-story.mjs \
 *     --topic tech-ai \
 *     --title "Headline here" \
 *     --summary "2-3 sentence brief." \
 *     --takeaway "Why it matters in one line." \
 *     --source "Source Name" \
 *     --url "https://example.com/article" \
 *     [--date YYYY-MM-DD] [--featured]
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const ISSUES_DIR = path.join(ROOT_DIR, "public", "data", "issues");
const INDEX_PATH = path.join(ROOT_DIR, "public", "data", "index.json");

const TOPIC_LABELS = {
  "tech-ai": "Tech & AI",
  world: "World & Geopolitics",
  markets: "Business & Markets",
  science: "Science & Space",
  design: "Design & Culture"
};

function getArg(flag, fallback = "") {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return fallback;
  return process.argv[idx + 1];
}

async function main() {
  const date = getArg("--date", new Date().toISOString().slice(0, 10));
  const topic = getArg("--topic");
  const title = getArg("--title");
  const summary = getArg("--summary");
  const takeaway = getArg("--takeaway", "Curated pick by the editor.");
  const source = getArg("--source", "Editor's Desk");
  const url = getArg("--url", "https://github.com/ilkeratik/morning-brief");
  const featured = process.argv.includes("--featured");

  if (!TOPIC_LABELS[topic] || !title || !summary) {
    console.error("Required: --topic (tech-ai|world|markets|science|design) --title \"...\" --summary \"...\"");
    process.exit(1);
  }

  await fs.mkdir(ISSUES_DIR, { recursive: true });
  const issuePath = path.join(ISSUES_DIR, `${date}.json`);
  let issue;

  try {
    issue = JSON.parse(await fs.readFile(issuePath, "utf8"));
  } catch {
    const weekday = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
      weekday: "long",
      timeZone: "UTC"
    });
    issue = {
      date,
      edition: 1,
      generatedAt: new Date().toISOString(),
      greeting: `${weekday} Morning Edition`,
      leadId: null,
      stories: []
    };
  }

  const id = `${date}-manual-${Date.now().toString(36)}`;
  const words = (title + " " + summary).split(/\s+/).length;
  const story = {
    id,
    topic,
    topicLabel: TOPIC_LABELS[topic],
    title,
    summary,
    takeaway,
    source,
    url,
    publishedAt: new Date().toISOString(),
    readSeconds: Math.max(12, Math.round((words / 220) * 60) + 6),
    featured,
    manual: true
  };

  if (featured) {
    for (const s of issue.stories) s.featured = false;
    issue.leadId = id;
    issue.stories.unshift(story);
  } else {
    issue.stories.push(story);
    if (!issue.leadId) issue.leadId = id;
  }

  await fs.writeFile(issuePath, JSON.stringify(issue, null, 2) + "\n", "utf8");

  // Rebuild archive index
  const files = (await fs.readdir(ISSUES_DIR))
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort();
  const summaries = [];
  let edition = 1;
  for (const f of files) {
    const p = path.join(ISSUES_DIR, f);
    const data = JSON.parse(await fs.readFile(p, "utf8"));
    if (data.edition !== edition) {
      data.edition = edition;
      await fs.writeFile(p, JSON.stringify(data, null, 2) + "\n", "utf8");
    }
    const totalSec = (data.stories || []).reduce((a, s) => a + (s.readSeconds || 20), 0);
    const lead = (data.stories || []).find((s) => s.id === data.leadId) || data.stories?.[0];
    summaries.push({
      date: data.date,
      edition,
      leadTitle: lead?.title || "Daily Morning Brief",
      storyCount: (data.stories || []).length,
      readMinutes: Math.max(1, Math.round(totalSec / 60)),
      topics: [...new Set((data.stories || []).map((s) => s.topic))]
    });
    edition++;
  }
  summaries.reverse();
  await fs.writeFile(
    INDEX_PATH,
    JSON.stringify(
      {
        siteTitle: "The Morning Brief",
        updatedAt: new Date().toISOString(),
        latestDate: summaries[0]?.date || null,
        issues: summaries
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  console.log(`[ok] Added manual story "${title}" to ${date} (${issue.stories.length} stories total).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
