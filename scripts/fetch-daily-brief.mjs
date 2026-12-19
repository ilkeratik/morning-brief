#!/usr/bin/env node
/**
 * Daily Morning Brief — Automated RSS/Atom News Fetcher
 * Zero dependencies (Node 20+ ESM). Fetches curated feeds across 5 topics,
 * deduplicates, preserves manually curated stories, and updates the archive index.
 *
 * Usage:
 *   node scripts/fetch-daily-brief.mjs [--date YYYY-MM-DD] [--dry-run]
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "public", "data");
const ISSUES_DIR = path.join(DATA_DIR, "issues");
const INDEX_PATH = path.join(DATA_DIR, "index.json");

export const TOPICS = [
  {
    id: "tech-ai",
    label: "Tech & AI",
    maxStories: 10,
    feeds: [
      { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
      { name: "TechCrunch", url: "https://techcrunch.com/feed/" },
      { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/technology-lab" },
      { name: "MIT Tech Review", url: "https://www.technologyreview.com/feed/" },
      { name: "OpenAI", url: "https://openai.com/news/rss.xml" },
      { name: "Wired AI", url: "https://www.wired.com/feed/tag/ai/latest/rss" },
      { name: "VentureBeat AI", url: "https://venturebeat.com/category/ai/feed/" },
      { name: "Hugging Face", url: "https://huggingface.co/blog/feed.xml" }
    ]
  },
  {
    id: "world",
    label: "World & Geopolitics",
    maxStories: 3,
    feeds: [
      { name: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
      { name: "NPR World", url: "https://feeds.npr.org/1004/rss.xml" },
      { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" }
    ]
  },
  {
    id: "markets",
    label: "Business & Markets",
    maxStories: 3,
    feeds: [
      { name: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
      { name: "CNBC", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114" },
      { name: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" }
    ]
  },
  {
    id: "science",
    label: "Science & Space",
    maxStories: 3,
    feeds: [
      { name: "NASA", url: "https://www.nasa.gov/news-release/feed/" },
      { name: "Ars Science", url: "https://feeds.arstechnica.com/arstechnica/science" },
      { name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/top/science.xml" }
    ]
  },
  {
    id: "design",
    label: "Design & Culture",
    maxStories: 3,
    feeds: [
      { name: "Fast Company", url: "https://www.fastcompany.com/co-design/rss" },
      { name: "Smashing Mag", url: "https://www.smashingmagazine.com/feed/" },
      { name: "Aeon", url: "https://aeon.co/feed.rss" }
    ]
  }
];

function decodeEntities(str) {
  if (!str) return "";
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&rdquo;/g, '"')
    .replace(/&ldquo;/g, '"')
    .replace(/&hellip;/g, "…");
}

function stripHtml(str) {
  return decodeEntities(str)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function summarizeText(rawText, fallbackTitle) {
  const clean = stripHtml(rawText)
    .replace(/^Comments\s*/i, "")
    .replace(/Article URL:\s*https?:\/\/\S+/gi, "")
    .replace(/Comments URL:\s*https?:\/\/\S+/gi, "")
    .replace(/Points:\s*\d+/gi, "")
    .replace(/#\s*Comments:\s*\d+/gi, "")
    .replace(/Today[’']s APOD[\s\S]*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!clean || clean.length < 35 || /Submissions\s+Index\s+Search\s+Calendar/i.test(clean)) {
    return `Developing story covered by the morning desk: ${fallbackTitle}. Open the original report for full details and context.`;
  }

  // Split into sentences and keep 2 crisp sentences up to ~280 chars
  const sentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  let summary = "";
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((summary + " " + trimmed).trim().length <= 290) {
      summary = (summary + " " + trimmed).trim();
      if (summary.length >= 130) break;
    } else if (!summary) {
      summary = trimmed.slice(0, 275).replace(/\s+\S*$/, "") + "…";
      break;
    } else {
      break;
    }
  }
  return summary || clean.slice(0, 260);
}

function extractTag(block, tagNames) {
  for (const tag of tagNames) {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i");
    const m = block.match(re);
    if (m && m[1]) return m[1].trim();
  }
  return "";
}

function extractAtomLink(block) {
  const alt = block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i)
    || block.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']alternate["']/i)
    || block.match(/<link[^>]+href=["']([^"']+)["']/i);
  if (alt && alt[1]) return decodeEntities(alt[1].trim());
  return decodeEntities(extractTag(block, ["link", "guid"]));
}

export function parseFeedXml(xml, sourceName) {
  const items = [];
  const isAtom = /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml);
  const pattern = isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi;
  const matches = xml.match(pattern) || [];

  for (const block of matches) {
    const rawTitle = extractTag(block, ["title"]);
    const title = stripHtml(rawTitle);
    const url = isAtom
      ? extractAtomLink(block)
      : decodeEntities(extractTag(block, ["link"]) || extractAtomLink(block));
    const rawDesc = extractTag(block, ["description", "summary", "content:encoded", "content"]);
    const rawDate = extractTag(block, ["pubDate", "published", "updated", "dc:date"]);

    if (!title || !url || !/^https?:\/\//i.test(url)) continue;

    const parsedDate = rawDate ? new Date(rawDate) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    const summary = summarizeText(rawDesc, title);
    const words = (title + " " + summary).split(/\s+/).length;
    const readSeconds = Math.max(12, Math.min(45, Math.round((words / 220) * 60) + 6));

    items.push({
      title,
      summary,
      source: sourceName,
      url,
      publishedAt,
      readSeconds
    });
  }
  return items;
}

function normalizeTitleKey(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 6)
    .join(" ");
}

async function fetchWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "MorningBriefBot/1.0 (+https://github.com/ilkeratik/morning-brief)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function formatGreeting(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  const weekday = d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return `${weekday} Morning Edition`;
}

async function rebuildIndex() {
  await fs.mkdir(ISSUES_DIR, { recursive: true });
  const files = (await fs.readdir(ISSUES_DIR))
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort(); // oldest first for edition numbering

  const issueSummaries = [];
  let editionNum = 1;

  for (const file of files) {
    const fullPath = path.join(ISSUES_DIR, file);
    const raw = await fs.readFile(fullPath, "utf8");
    const issue = JSON.parse(raw);

    if (issue.edition !== editionNum) {
      issue.edition = editionNum;
      await fs.writeFile(fullPath, JSON.stringify(issue, null, 2) + "\n", "utf8");
    }

    const totalSec = (issue.stories || []).reduce((acc, s) => acc + (s.readSeconds || 20), 0);
    const lead = (issue.stories || []).find((s) => s.id === issue.leadId) || issue.stories?.[0];
    const topics = [...new Set((issue.stories || []).map((s) => s.topic))];

    issueSummaries.push({
      date: issue.date,
      edition: editionNum,
      leadTitle: lead?.title || "Daily Morning Brief",
      storyCount: (issue.stories || []).length,
      readMinutes: Math.max(1, Math.round(totalSec / 60)),
      topics
    });
    editionNum++;
  }

  issueSummaries.reverse(); // newest first

  const indexData = {
    siteTitle: "The Morning Brief",
    updatedAt: new Date().toISOString(),
    latestDate: issueSummaries[0]?.date || null,
    issues: issueSummaries
  };

  await fs.writeFile(INDEX_PATH, JSON.stringify(indexData, null, 2) + "\n", "utf8");
  return indexData;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const dateIdx = args.indexOf("--date");
  const targetDate =
    dateIdx !== -1 && args[dateIdx + 1]
      ? args[dateIdx + 1]
      : new Date().toISOString().slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    console.error(`Invalid --date format: ${targetDate} (expected YYYY-MM-DD)`);
    process.exit(1);
  }

  await fs.mkdir(ISSUES_DIR, { recursive: true });
  const issuePath = path.join(ISSUES_DIR, `${targetDate}.json`);

  // Preserve any manually curated stories for today
  let manualStories = [];
  try {
    const existing = JSON.parse(await fs.readFile(issuePath, "utf8"));
    manualStories = (existing.stories || []).filter((s) => s.manual === true);
  } catch {
    // No existing issue for this date
  }

  const seenUrls = new Set(manualStories.map((s) => s.url));
  const seenKeys = new Set(manualStories.map((s) => normalizeTitleKey(s.title)));
  const fetchedStories = [];
  let succeededFeeds = 0;

  for (const topic of TOPICS) {
    const candidates = [];
    for (const feed of topic.feeds) {
      try {
        const xml = await fetchWithTimeout(feed.url);
        const parsed = parseFeedXml(xml, feed.name);
        if (parsed.length > 0) succeededFeeds++;
        candidates.push(...parsed.slice(0, 5));
      } catch (err) {
        console.warn(`[warn] ${topic.label} (${feed.name}): ${err.message}`);
      }
    }

    // Sort newest first while keeping source diversity
    const targetCutoff = new Date(`${targetDate}T23:59:59.999Z`).getTime();
    const filteredCandidates = candidates.filter((item) => new Date(item.publishedAt).getTime() <= targetCutoff);
    const pool = filteredCandidates.length >= topic.maxStories ? filteredCandidates : candidates;
    pool.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

    const topicManualCount = manualStories.filter((s) => s.topic === topic.id).length;
    const needed = Math.max(0, topic.maxStories - topicManualCount);
    const usedSources = new Map();
    let picked = 0;

    for (const item of pool) {
      if (picked >= needed) break;
      const key = normalizeTitleKey(item.title);
      if (seenUrls.has(item.url) || (key && seenKeys.has(key))) continue;
      const srcCount = usedSources.get(item.source) || 0;
      if (srcCount >= 2 && candidates.length > needed) continue;

      seenUrls.add(item.url);
      if (key) seenKeys.add(key);
      usedSources.set(item.source, srcCount + 1);

      fetchedStories.push({
        id: `${targetDate}-${topic.id}-${picked + 1}`,
        topic: topic.id,
        topicLabel: topic.label,
        title: item.title,
        summary: item.summary,
        takeaway: `Reported by ${item.source} · ${topic.label}`,
        source: item.source,
        url: item.url,
        publishedAt: item.publishedAt,
        readSeconds: item.readSeconds,
        featured: false,
        manual: false
      });
      picked++;
    }
  }

  const allStories = [...manualStories, ...fetchedStories];
  if (allStories.length === 0) {
    console.error(`[error] Fetched 0 stories (${succeededFeeds} feeds responded). Keeping existing data intact.`);
    process.exit(1);
  }

  // Mark the first story (or first manually featured story) as the Lead
  const leadStory = allStories.find((s) => s.featured) || allStories[0];
  leadStory.featured = true;

  const issue = {
    date: targetDate,
    edition: 1, // recalculated by rebuildIndex
    generatedAt: new Date().toISOString(),
    greeting: formatGreeting(targetDate),
    leadId: leadStory.id,
    stories: allStories
  };

  if (dryRun) {
    console.log(JSON.stringify(issue, null, 2));
    return;
  }

  await fs.writeFile(issuePath, JSON.stringify(issue, null, 2) + "\n", "utf8");
  const indexData = await rebuildIndex();
  console.log(
    `[ok] Wrote ${allStories.length} stories for ${targetDate} (${succeededFeeds} feeds). Archive now has ${indexData.issues.length} editions.`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
