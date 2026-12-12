# The Morning Brief

An editorial daily news digest with a persistent daily archive and a **Fast Reels** swipe view, automatically updated every morning via GitHub Actions and hosted on GitHub Pages.

## Live Site

**https://ilkeratik.github.io/morning-brief/**

## Features

- **Editorial Paper Reader (`Brief`)**: Warm archival newsprint aesthetic with dark mode toggle, Lead Story spotlight, topic filters (**Tech & AI**, **World & Geopolitics**, **Business & Markets**, **Science & Space**, **Design & Culture**), inline search, and read/saved tracking in `localStorage`.
- **Fast Reels Mode (`Reels`)**: Vertical snap-scroll swipe experience designed so you never waste time swiping through dozens of items:
  - **Bottom Topic Jump Dock**: Jump straight to any topic in 1 tap.
  - **Skip Topic (`N`)**: Skip remaining stories in the current topic immediately.
  - **Speed Decks**: Switch between `All`, `Top 5` (one lead story per topic — 60s briefing), `Unread`, and `Saved`.
  - **Clickable Progress Rail**: Tap any segment at the top to jump directly to that story.
  - **Auto-Advance**: Optional `6s` or `10s` hands-free timer (press & hold to pause).
- **Daily Archive**: Every day's edition is stored at `data/issues/YYYY-MM-DD.json` and indexed in `data/index.json`. Shareable deep links work via `?date=YYYY-MM-DD` and `?view=reels`.

## Keyboard Shortcuts

- **Brief View**: `R` open Reels · `A` open Archive · `T` toggle Dark/Light theme · `/` focus Search
- **Reels View**: `↓` / `J` / `Space` next · `↑` / `K` previous · `N` skip to next topic · `S` save story · `O` / `Enter` open original article · `Esc` return to Brief

## Automation & Manual Curation

### Automatic Daily Updates
`.github/workflows/daily-brief.yml` runs every day at **06:00 UTC** (and can also be triggered manually via **Actions → Daily Morning Brief → Run workflow**). It executes `scripts/fetch-daily-brief.mjs`, saves `data/issues/YYYY-MM-DD.json`, updates `data/index.json`, commits to `main`, and deploys to GitHub Pages.

### Manually Adding a Curated Story
Stories added via `scripts/add-story.mjs` are marked `manual: true` so the automated fetcher preserves them:

```bash
node scripts/add-story.mjs \
  --topic tech-ai \
  --title "Your custom headline" \
  --summary "Concise 2-3 sentence brief." \
  --takeaway "Why it matters in one line." \
  --source "Source Name" \
  --url "https://example.com/article" \
  --featured
```
