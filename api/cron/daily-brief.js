import { generateLiveBrief } from "../brief.js";

/**
 * Vercel Cron Job: runs daily at 07:00 UTC (scheduled in vercel.json).
 * Warms today's live brief directly from Vercel's open network.
 */
export default async function handler(_req, res) {
  try {
    const brief = await generateLiveBrief();
    if (!brief) {
      return res.status(502).json({ ok: false, error: "No RSS feeds responded" });
    }

    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json({
      ok: true,
      date: brief.date,
      storyCount: brief.stories.length,
      generatedAt: brief.generatedAt
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : "Cron execution failed"
    });
  }
}
