# The Morning Brief

An editorial daily news digest built with **React + TypeScript + Vite**, featuring a persistent daily archive and a **Fast Reels** swipe view. Deployed on Vercel (and GitHub Pages–ready).

## Live Site

**https://morning-brief-weld.vercel.app**

## Project Structure

```
├── index.html                  # Vite HTML entry
├── src/
│   ├── main.tsx                # React mount
│   ├── App.tsx                 # Top-level composition & global shortcuts
│   ├── types/
│   │   └── brief.ts            # Story, Issue, ArchiveIndex types & TOPICS map
│   ├── utils/
│   │   └── format.ts           # Date & read-time helpers
│   ├── hooks/
│   │   ├── useMorningBrief.ts  # Archive loading, caching, read/saved state
│   │   └── useTheme.ts         # Light/Dark editorial theme hook
│   ├── components/
│   │   ├── Header.tsx          # Archive button, Brief/Reels switcher, theme toggle
│   │   ├── Masthead.tsx        # Newspaper dateline + Rapid Reels CTAs
│   │   ├── FilterBar.tsx       # Topic pills + search input
│   │   ├── LeadStory.tsx       # Featured lead spotlight
│   │   ├── TopicSection.tsx    # Topic beat heading + story grid
│   │   ├── StoryCard.tsx       # Individual editorial story card
│   │   ├── ReelsView.tsx       # Fast swipe Reels mode + Topic Jump Dock
│   │   └── ArchiveDrawer.tsx   # Slide-over back-issues drawer
│   └── styles/
│       └── index.css           # Editorial Paper & Reels design system
├── public/data/
│   ├── index.json              # Archive manifest (newest first)
│   └── issues/YYYY-MM-DD.json  # Daily editions
└── scripts/
    ├── fetch-daily-brief.mjs   # Zero-dependency RSS/Atom daily fetcher
    └── add-story.mjs           # CLI to manually add/feature stories
```

## Local Development

```bash
npm install
npm run dev        # Start local Vite dev server
npm run build      # Type-check and build production bundle to dist/
npm run fetch:brief # Fetch today's RSS stories into public/data/
```

## Keyboard Shortcuts

- **Brief View**: `R` open Reels · `A` open Archive · `T` toggle Dark/Light theme · `/` focus Search
- **Reels View**: `↓` / `J` / `Space` next · `↑` / `K` previous · `N` skip to next topic · `S` save story · `O` / `Enter` open original article · `Esc` return to Brief
