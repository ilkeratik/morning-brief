/**
 * Vercel Serverless Function: GET /api/brief
 * Fetches today's Morning Brief directly from curated RSS/Atom feeds.
 * Cached at Vercel's Edge CDN (1h fresh, 24h stale-while-revalidate) so it is
 * instant, free, and always up to date — no external tokens required.
 */

const TOPICS = [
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
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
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
    return `Developing story: ${fallbackTitle}. Open the original report for full context.`;
  }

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
  const alt =
    block.match(/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i) ||
    block.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']alternate["']/i) ||
    block.match(/<link[^>]+href=["']([^"']+)["']/i);
  if (alt && alt[1]) return decodeEntities(alt[1].trim());
  return decodeEntities(extractTag(block, ["link", "guid"]));
}

function parseFeedXml(xml, sourceName) {
  const items = [];
  const isAtom = /<entry[\s>]/i.test(xml) && !/<item[\s>]/i.test(xml);
  const pattern = isAtom ? /<entry\b[\s\S]*?<\/entry>/gi : /<item\b[\s\S]*?<\/item>/gi;
  const matches = xml.match(pattern) || [];

  for (const block of matches) {
    const title = stripHtml(extractTag(block, ["title"]));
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

    items.push({ title, summary, source: sourceName, url, publishedAt, readSeconds });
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

async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "MorningBriefBot/1.0 (+https://morning-brief-weld.vercel.app)",
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function generateLiveBrief(targetDate = new Date().toISOString().slice(0, 10)) {
  const seenUrls = new Set();
  const seenKeys = new Set();
  const stories = [];

  // Fetch all topics in parallel for fast serverless response
  const topicResults = await Promise.all(
    TOPICS.map(async (topic) => {
      const feedResults = await Promise.allSettled(
        topic.feeds.map(async (feed) => {
          const xml = await fetchWithTimeout(feed.url);
          return parseFeedXml(xml, feed.name).slice(0, 5);
        })
      );
      const candidates = feedResults
        .filter((r) => r.status === "fulfilled")
        .flatMap((r) => r.value)
        .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
      return { topic, candidates };
    })
  );

  for (const { topic, candidates } of topicResults) {
    const usedSources = new Map();
    let picked = 0;

    for (const item of candidates) {
      if (picked >= topic.maxStories) break;
      const key = normalizeTitleKey(item.title);
      if (seenUrls.has(item.url) || (key && seenKeys.has(key))) continue;
      const srcCount = usedSources.get(item.source) || 0;
      if (srcCount >= 2 && candidates.length > topic.maxStories) continue;

      seenUrls.add(item.url);
      if (key) seenKeys.add(key);
      usedSources.set(item.source, srcCount + 1);

      stories.push({
        id: `${targetDate}-${topic.id}-${picked + 1}`,
        topic: topic.id,
        topicLabel: topic.label,
        title: item.title,
        summary: item.summary,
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

  if (stories.length === 0) return null;

  stories[0].featured = true;
  const weekday = new Date(`${targetDate}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    timeZone: "UTC"
  });

  return {
    date: targetDate,
    edition: 1, // adjusted by frontend relative to archive length
    generatedAt: new Date().toISOString(),
    greeting: `${weekday} Morning Edition`,
    leadId: stories[0].id,
    stories
  };
}

export default async function handler(_req, res) {
  try {
    const brief = await generateLiveBrief();
    if (!brief) {
      return res.status(502).json({ error: "No RSS feeds responded" });
    }
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json(brief);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : "Failed to fetch brief" });
  }
}
