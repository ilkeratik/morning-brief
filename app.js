/**
 * The Morning Brief — Application Logic
 * Handles:
 *  - Daily archive loading (?date=YYYY-MM-DD) & caching
 *  - Editorial Brief reader (topic filters, search, lead spotlight, read/saved state)
 *  - Fast Reels swipe view (scroll-snap, wheel cooldown, keyboard nav,
 *    clickable progress rail, Top-5 / Unread / Saved deck filters,
 *    Skip-Topic jump, Bottom Topic Jump Dock, Auto-Advance timer)
 */

const TOPIC_META = {
  "tech-ai": { label: "Tech & AI", short: "Tech & AI", color: "var(--topic-tech)" },
  world: { label: "World & Geopolitics", short: "World", color: "var(--topic-world)" },
  markets: { label: "Business & Markets", short: "Markets", color: "var(--topic-markets)" },
  science: { label: "Science & Space", short: "Science", color: "var(--topic-science)" },
  design: { label: "Design & Culture", short: "Design", color: "var(--topic-design)" }
};

const STORAGE_KEYS = {
  theme: "mb_theme_v1",
  read: "mb_read_ids_v1",
  saved: "mb_saved_ids_v1"
};

const state = {
  index: null,
  issue: null,
  issueCache: new Map(),
  activeDate: null,
  activeTopic: "all",
  searchQuery: "",
  mode: "brief", // 'brief' | 'reels'
  reelsDeckMode: "all", // 'all' | 'top5' | 'unread' | 'saved'
  reelsStories: [],
  reelsIndex: 0,
  autoSeconds: 0, // 0 = off, 6, 10
  autoTimer: null,
  reelsPaused: false,
  readIds: new Set(loadJsonArray(STORAGE_KEYS.read)),
  savedIds: new Set(loadJsonArray(STORAGE_KEYS.saved))
};

// DOM Elements
const els = {
  readProgressBar: document.getElementById("read-progress-bar"),
  archiveOpenBtn: document.getElementById("archive-open-btn"),
  archiveCountBadge: document.getElementById("archive-count-badge"),
  modeBriefBtn: document.getElementById("mode-brief-btn"),
  modeReelsBtn: document.getElementById("mode-reels-btn"),
  themeToggleBtn: document.getElementById("theme-toggle-btn"),
  themeIconMoon: document.getElementById("theme-icon-moon"),
  themeIconSun: document.getElementById("theme-icon-sun"),

  editionNumber: document.getElementById("edition-number"),
  editionDateLabel: document.getElementById("edition-date-label"),
  editionStats: document.getElementById("edition-stats"),
  launchReelsHeroBtn: document.getElementById("launch-reels-hero-btn"),
  launchTop5ReelsBtn: document.getElementById("launch-top5-reels-btn"),
  topicFilterList: document.getElementById("topic-filter-list"),
  storySearchInput: document.getElementById("story-search-input"),
  briefStatus: document.getElementById("brief-status"),
  leadStorySection: document.getElementById("lead-story-section"),
  storiesContainer: document.getElementById("stories-container"),

  reelsView: document.getElementById("reels-view"),
  reelsProgressRail: document.getElementById("reels-progress-rail"),
  reelsCloseBtn: document.getElementById("reels-close-btn"),
  reelsCounter: document.getElementById("reels-counter"),
  reelsAutoBtn: document.getElementById("reels-auto-btn"),
  reelsAutoLabel: document.getElementById("reels-auto-label"),
  reelsTrack: document.getElementById("reels-track"),
  reelsPrevBtn: document.getElementById("reels-prev-btn"),
  reelsNextBtn: document.getElementById("reels-next-btn"),
  reelsSkipTopicBtn: document.getElementById("reels-skip-topic-btn"),
  reelsTopicDock: document.getElementById("reels-topic-dock"),

  archiveBackdrop: document.getElementById("archive-backdrop"),
  archiveDrawer: document.getElementById("archive-drawer"),
  archiveCloseBtn: document.getElementById("archive-close-btn"),
  archiveSearchInput: document.getElementById("archive-search-input"),
  archiveList: document.getElementById("archive-list"),
  toast: document.getElementById("toast")
};

function loadJsonArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set].slice(-500)));
  } catch {
    // ignore storage quota errors
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatLongDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  });
}

function formatShortDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC"
  });
}

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add("hidden"), 2200);
}

/* ==========================================================================
   Theme Management
   ========================================================================== */

function initTheme() {
  const stored = localStorage.getItem(STORAGE_KEYS.theme);
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const theme = stored || (prefersDark ? "dark" : "light");
  applyTheme(theme);
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  const isDark = theme === "dark";
  els.themeIconMoon.classList.toggle("hidden", isDark);
  els.themeIconSun.classList.toggle("hidden", !isDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", isDark ? "#141311" : "#F6F2E9");
}

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  applyTheme(current === "dark" ? "light" : "dark");
}

/* ==========================================================================
   Data Fetching & Archive Routing
   ========================================================================== */

async function fetchIndex() {
  const res = await fetch(`./data/index.json?v=${Date.now()}`);
  if (!res.ok) throw new Error(`Could not load archive index (${res.status})`);
  return await res.json();
}

async function fetchIssue(dateStr) {
  if (state.issueCache.has(dateStr)) return state.issueCache.get(dateStr);
  const res = await fetch(`./data/issues/${dateStr}.json`);
  if (!res.ok) throw new Error(`Could not load edition for ${dateStr}`);
  const data = await res.json();
  state.issueCache.set(dateStr, data);
  return data;
}

function getDateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const date = params.get("date");
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

function updateUrlParams(dateStr, mode = state.mode) {
  const url = new URL(window.location.href);
  if (dateStr && state.index?.latestDate && dateStr !== state.index.latestDate) {
    url.searchParams.set("date", dateStr);
  } else {
    url.searchParams.delete("date");
  }
  if (mode === "reels") {
    url.searchParams.set("view", "reels");
  } else {
    url.searchParams.delete("view");
  }
  window.history.replaceState({}, "", url.toString());
}

async function loadEdition(dateStr) {
  try {
    els.briefStatus.textContent = "Loading morning edition…";
    els.briefStatus.classList.remove("hidden");

    const issue = await fetchIssue(dateStr);
    state.issue = issue;
    state.activeDate = dateStr;
    state.activeTopic = "all";
    state.searchQuery = "";
    els.storySearchInput.value = "";

    updateUrlParams(dateStr, state.mode);
    els.briefStatus.classList.add("hidden");
    renderAll();
    renderArchiveList();
  } catch (err) {
    els.briefStatus.textContent = `Unable to load edition: ${err.message}`;
    els.briefStatus.classList.remove("hidden");
  }
}

/* ==========================================================================
   State Helpers (Read / Saved)
   ========================================================================== */

function markRead(storyId) {
  if (!storyId || state.readIds.has(storyId)) return;
  state.readIds.add(storyId);
  saveSet(STORAGE_KEYS.read, state.readIds);
  updateReadingProgress();
  const card = document.querySelector(`.story-card[data-story-id="${CSS.escape(storyId)}"]`);
  if (card) card.classList.add("is-read");
}

function toggleSave(storyId) {
  if (!storyId) return;
  if (state.savedIds.has(storyId)) {
    state.savedIds.delete(storyId);
    showToast("Removed from saved");
  } else {
    state.savedIds.add(storyId);
    showToast("Saved for later");
  }
  saveSet(STORAGE_KEYS.saved, state.savedIds);
  renderBriefFilters();
  renderLeadStory();
  renderStorySections();
  if (state.mode === "reels") {
    updateReelSaveButtons(storyId);
  }
}

function updateReadingProgress() {
  const stories = state.issue?.stories || [];
  if (stories.length === 0) {
    els.readProgressBar.style.width = "0%";
    return;
  }
  const readCount = stories.filter((s) => state.readIds.has(s.id)).length;
  const pct = Math.round((readCount / stories.length) * 100);
  els.readProgressBar.style.width = `${pct}%`;
}

/* ==========================================================================
   Editorial Brief Rendering
   ========================================================================== */

function renderAll() {
  renderMasthead();
  renderBriefFilters();
  renderLeadStory();
  renderStorySections();
  updateReadingProgress();
}

function renderMasthead() {
  const issue = state.issue;
  if (!issue) return;
  const totalSec = issue.stories.reduce((a, s) => a + (s.readSeconds || 20), 0);
  const mins = Math.max(1, Math.round(totalSec / 60));
  const edNum = String(issue.edition || 1).padStart(2, "0");

  els.editionNumber.textContent = `EDITION #${edNum}`;
  els.editionDateLabel.textContent = formatLongDate(issue.date).toUpperCase();
  els.editionStats.textContent = `${issue.stories.length} STORIES · ~${mins} MIN READ`;
  document.title = `The Morning Brief — ${formatShortDate(issue.date)}`;
}

function getFilteredStories() {
  const stories = state.issue?.stories || [];
  const q = state.searchQuery.trim().toLowerCase();

  return stories.filter((s) => {
    if (state.activeTopic === "saved" && !state.savedIds.has(s.id)) return false;
    if (state.activeTopic !== "all" && state.activeTopic !== "saved" && s.topic !== state.activeTopic) {
      return false;
    }
    if (q) {
      const hay = `${s.title} ${s.summary} ${s.source} ${s.topicLabel}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderBriefFilters() {
  const stories = state.issue?.stories || [];
  const counts = {};
  for (const s of stories) counts[s.topic] = (counts[s.topic] || 0) + 1;
  const savedInIssue = stories.filter((s) => state.savedIds.has(s.id)).length;

  const pills = [
    `<button type="button" class="topic-pill ${state.activeTopic === "all" ? "is-active" : ""}" data-topic="all">All <span>${stories.length}</span></button>`
  ];

  for (const [topicId, meta] of Object.entries(TOPIC_META)) {
    if (!counts[topicId]) continue;
    pills.push(
      `<button type="button" class="topic-pill ${state.activeTopic === topicId ? "is-active" : ""}" data-topic="${topicId}">
        <span class="topic-dot" style="background:${meta.color}"></span>
        <span>${meta.short}</span>
        <span>${counts[topicId]}</span>
      </button>`
    );
  }

  pills.push(
    `<button type="button" class="topic-pill ${state.activeTopic === "saved" ? "is-active" : ""}" data-topic="saved">
      <span>Saved</span>
      <span>${savedInIssue}</span>
    </button>`
  );

  els.topicFilterList.innerHTML = pills.join("");
}

function renderLeadStory() {
  const issue = state.issue;
  if (!issue || state.activeTopic !== "all" || state.searchQuery.trim()) {
    els.leadStorySection.classList.add("hidden");
    return;
  }

  const lead = issue.stories.find((s) => s.id === issue.leadId) || issue.stories[0];
  if (!lead) {
    els.leadStorySection.classList.add("hidden");
    return;
  }

  const meta = TOPIC_META[lead.topic] || { label: lead.topicLabel, color: "var(--accent)" };
  const isSaved = state.savedIds.has(lead.id);

  els.leadStorySection.classList.remove("hidden");
  els.leadStorySection.innerHTML = `
    <article class="lead-card" data-story-id="${escapeHtml(lead.id)}">
      <div>
        <div class="lead-kicker">
          <span class="topic-dot" style="background:${meta.color}"></span>
          <span class="lead-kicker-label">The Lead · ${escapeHtml(meta.label)}</span>
        </div>
        <h2 class="lead-title">
          <a href="${escapeHtml(lead.url)}" target="_blank" rel="noopener noreferrer" data-read-id="${escapeHtml(lead.id)}">${escapeHtml(lead.title)}</a>
        </h2>
        <p class="lead-summary">${escapeHtml(lead.summary)}</p>
      </div>
      <div class="lead-aside">
        <p class="lead-takeaway">${escapeHtml(lead.takeaway || `Reported by ${lead.source}`)}</p>
        <div class="lead-meta mono-meta">
          <span>${escapeHtml(lead.source)}</span>
          <span>·</span>
          <span>${lead.readSeconds || 20}s read</span>
        </div>
        <div class="card-actions">
          <a class="action-link" href="${escapeHtml(lead.url)}" target="_blank" rel="noopener noreferrer" data-read-id="${escapeHtml(lead.id)}">Read source ↗</a>
          <button type="button" class="action-chip" data-open-reel-id="${escapeHtml(lead.id)}">▶ Reel</button>
          <button type="button" class="action-chip ${isSaved ? "is-saved" : ""}" data-save-id="${escapeHtml(lead.id)}">${isSaved ? "★ Saved" : "☆ Save"}</button>
        </div>
      </div>
    </article>
  `;
}

function renderStorySections() {
  const filtered = getFilteredStories();
  const hideLead = state.activeTopic === "all" && !state.searchQuery.trim() && state.issue?.leadId;
  const visible = hideLead ? filtered.filter((s) => s.id !== state.issue.leadId) : filtered;

  if (visible.length === 0) {
    els.storiesContainer.innerHTML = `
      <div class="status-banner">
        No stories match this filter. Try switching topics or clearing your search.
      </div>
    `;
    return;
  }

  // Group by topic in canonical order
  const groups = new Map();
  for (const topicId of Object.keys(TOPIC_META)) groups.set(topicId, []);
  for (const story of visible) {
    if (!groups.has(story.topic)) groups.set(story.topic, []);
    groups.get(story.topic).push(story);
  }

  const sectionsHtml = [];
  for (const [topicId, list] of groups.entries()) {
    if (list.length === 0) continue;
    const meta = TOPIC_META[topicId] || { label: topicId, color: "var(--accent)" };

    const cardsHtml = list
      .map((s) => {
        const isRead = state.readIds.has(s.id);
        const isSaved = state.savedIds.has(s.id);
        return `
          <article class="story-card ${isRead ? "is-read" : ""}" data-story-id="${escapeHtml(s.id)}">
            <div>
              <div class="story-card-top">
                <span class="story-source">
                  <span class="story-read-dot" aria-hidden="true"></span>
                  ${escapeHtml(s.source)}
                </span>
                <span class="mono-meta">${s.readSeconds || 20}s</span>
              </div>
              <h3 class="story-title">
                <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" data-read-id="${escapeHtml(s.id)}">${escapeHtml(s.title)}</a>
              </h3>
              <p class="story-summary">${escapeHtml(s.summary)}</p>
            </div>
            <div class="story-card-footer">
              <a class="action-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" data-read-id="${escapeHtml(s.id)}">Read ↗</a>
              <div class="card-actions">
                <button type="button" class="action-chip" data-open-reel-id="${escapeHtml(s.id)}" title="Open in Reels">▶ Reel</button>
                <button type="button" class="action-chip ${isSaved ? "is-saved" : ""}" data-save-id="${escapeHtml(s.id)}">${isSaved ? "★" : "☆"}</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    sectionsHtml.push(`
      <div class="topic-section" id="section-${topicId}">
        <div class="topic-section-header">
          <div class="topic-section-title-wrap">
            <span class="topic-dot" style="background:${meta.color};width:9px;height:9px;"></span>
            <h2 class="topic-section-title">${escapeHtml(meta.label)}</h2>
          </div>
          <button type="button" class="action-chip" data-reels-topic="${topicId}">Swipe ${escapeHtml(meta.short)} ▶</button>
        </div>
        <div class="story-grid">${cardsHtml}</div>
      </div>
    `);
  }

  els.storiesContainer.innerHTML = sectionsHtml.join("");
}

/* ==========================================================================
   FAST REELS ENGINE
   ========================================================================== */

function buildReelsDeck(deckMode = state.reelsDeckMode) {
  const all = state.issue?.stories || [];
  if (deckMode === "top5") {
    const picked = [];
    const seenTopics = new Set();
    for (const s of all) {
      if (!seenTopics.has(s.topic)) {
        seenTopics.add(s.topic);
        picked.push(s);
      }
    }
    return picked;
  }
  if (deckMode === "unread") {
    return all.filter((s) => !state.readIds.has(s.id));
  }
  if (deckMode === "saved") {
    return all.filter((s) => state.savedIds.has(s.id));
  }
  return all;
}

function openReels({ deckMode = "all", startStoryId = null, startTopic = null } = {}) {
  if (!state.issue) return;
  state.mode = "reels";
  state.reelsDeckMode = deckMode;

  document.body.classList.add("reels-open");
  els.reelsView.classList.remove("hidden");
  els.modeBriefBtn.classList.remove("is-active");
  els.modeBriefBtn.setAttribute("aria-selected", "false");
  els.modeReelsBtn.classList.add("is-active");
  els.modeReelsBtn.setAttribute("aria-selected", "true");

  updateReelsModePills();
  renderReelsDeck();

  let targetIdx = 0;
  if (startStoryId) {
    const idx = state.reelsStories.findIndex((s) => s.id === startStoryId);
    if (idx !== -1) targetIdx = idx;
  } else if (startTopic) {
    const idx = state.reelsStories.findIndex((s) => s.topic === startTopic);
    if (idx !== -1) targetIdx = idx;
  }

  jumpToReel(targetIdx, false);
  els.reelsTrack.focus({ preventScroll: true });
  updateUrlParams(state.activeDate, "reels");
}

function closeReels() {
  stopAutoAdvance();
  state.mode = "brief";
  document.body.classList.remove("reels-open");
  els.reelsView.classList.add("hidden");
  els.modeReelsBtn.classList.remove("is-active");
  els.modeReelsBtn.setAttribute("aria-selected", "false");
  els.modeBriefBtn.classList.add("is-active");
  els.modeBriefBtn.setAttribute("aria-selected", "true");
  updateUrlParams(state.activeDate, "brief");
}

function updateReelsModePills() {
  document.querySelectorAll(".reels-mode-pill").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.deck === state.reelsDeckMode);
  });
}

function renderReelsDeck() {
  state.reelsStories = buildReelsDeck(state.reelsDeckMode);
  const stories = state.reelsStories;

  // Render clickable progress segments
  els.reelsProgressRail.innerHTML = stories
    .map(
      (s, i) =>
        `<button type="button" class="reels-seg" data-reel-jump="${i}" aria-label="Jump to story ${i + 1}: ${escapeHtml(s.title)}" title="${escapeHtml(s.title)}">
          <span class="reels-seg-fill"></span>
        </button>`
    )
    .join("");

  // Render Bottom Topic Jump Dock
  const topicFirstIdx = new Map();
  stories.forEach((s, i) => {
    if (!topicFirstIdx.has(s.topic)) topicFirstIdx.set(s.topic, i);
  });

  els.reelsTopicDock.innerHTML = [...topicFirstIdx.entries()]
    .map(([topicId, firstIdx]) => {
      const meta = TOPIC_META[topicId] || { short: topicId, color: "var(--accent)" };
      const count = stories.filter((s) => s.topic === topicId).length;
      return `<button type="button" class="reels-dock-pill" data-dock-topic="${topicId}" data-dock-idx="${firstIdx}">
        <span class="topic-dot" style="background:${meta.color}"></span>
        <span>${escapeHtml(meta.short)}</span>
        <span style="opacity:0.6">${count}</span>
      </button>`;
    })
    .join("");

  if (stories.length === 0) {
    els.reelsTrack.innerHTML = `
      <div class="reel-slide">
        <article class="reel-card reel-end-card">
          <span class="mono-meta">EMPTY DECK</span>
          <h2 class="reel-end-title">Nothing left in "${escapeHtml(state.reelsDeckMode)}"</h2>
          <p class="reel-summary">Switch back to All stories or Top 5 to continue reading today's edition.</p>
          <div class="reel-end-actions">
            <button type="button" class="reel-primary-link" data-switch-deck="all">Show All Stories</button>
            <button type="button" class="reel-icon-btn" id="reels-empty-close">Return to Brief</button>
          </div>
        </article>
      </div>
    `;
    els.reelsCounter.textContent = "00 / 00";
    return;
  }

  // Render slides + Caught Up end card
  const slidesHtml = stories
    .map((s, idx) => {
      const meta = TOPIC_META[s.topic] || { label: s.topicLabel, color: "var(--accent)" };
      const isSaved = state.savedIds.has(s.id);
      const hasNextTopic = stories.slice(idx + 1).some((next) => next.topic !== s.topic);

      return `
        <div class="reel-slide" data-slide-index="${idx}" data-story-id="${escapeHtml(s.id)}">
          <article class="reel-card">
            <div class="reel-card-header">
              <span class="reel-topic-badge">
                <span class="topic-dot" style="background:${meta.color}"></span>
                <span>${escapeHtml(meta.label)}</span>
              </span>
              <span class="reel-meta-right">${escapeHtml(s.source)} · ${s.readSeconds || 20}s</span>
            </div>

            <h2 class="reel-title">${escapeHtml(s.title)}</h2>
            <p class="reel-summary">${escapeHtml(s.summary)}</p>
            <p class="reel-takeaway">${escapeHtml(s.takeaway || `Covered by ${s.source}`)}</p>

            <div class="reel-actions">
              <a class="reel-primary-link" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" data-read-id="${escapeHtml(s.id)}">
                Read Original ↗
              </a>
              <div class="reel-action-group">
                <button type="button" class="reel-icon-btn ${isSaved ? "is-saved" : ""}" data-reel-save="${escapeHtml(s.id)}">
                  ${isSaved ? "★ Saved" : "☆ Save"}
                </button>
                <button type="button" class="reel-icon-btn" data-reel-share="${escapeHtml(s.url)}" data-reel-title="${escapeHtml(s.title)}">
                  Share
                </button>
                ${
                  hasNextTopic
                    ? `<button type="button" class="reel-icon-btn" data-skip-topic-from="${idx}" title="Skip remaining ${escapeHtml(meta.short)} stories">Skip Topic ⏭</button>`
                    : ""
                }
              </div>
            </div>
          </article>
        </div>
      `;
    })
    .join("");

  const prevIssue = getAdjacentIssue(1); // older edition
  const endSlideHtml = `
    <div class="reel-slide" data-slide-index="${stories.length}" data-end-slide="true">
      <article class="reel-card reel-end-card">
        <span class="mono-meta">ALL CAUGHT UP</span>
        <h2 class="reel-end-title">You finished today's brief.</h2>
        <p class="reel-summary">
          ${stories.length} stories reviewed from ${escapeHtml(formatShortDate(state.issue.date))}.
          Saved stories stay bookmarked in your browser.
        </p>
        <div class="reel-end-actions">
          <button type="button" class="reel-primary-link" data-end-action="brief">Back to Editorial Brief</button>
          ${
            prevIssue
              ? `<button type="button" class="reel-icon-btn" data-end-action="prev-edition" data-date="${escapeHtml(prevIssue.date)}">Read ${escapeHtml(formatShortDate(prevIssue.date))} →</button>`
              : ""
          }
          <button type="button" class="reel-icon-btn" data-end-action="restart">Replay</button>
        </div>
      </article>
    </div>
  `;

  els.reelsTrack.innerHTML = slidesHtml + endSlideHtml;
}

function getAdjacentIssue(offset) {
  const list = state.index?.issues || [];
  const idx = list.findIndex((i) => i.date === state.activeDate);
  if (idx === -1) return null;
  return list[idx + offset] || null;
}

function jumpToReel(index, smooth = true) {
  const maxIdx = state.reelsStories.length; // includes end card
  const clamped = Math.max(0, Math.min(index, maxIdx));
  state.reelsIndex = clamped;

  const slide = els.reelsTrack.querySelector(`[data-slide-index="${clamped}"]`);
  if (slide) {
    slide.scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" });
  }
  syncReelsActiveState(clamped);
}

function syncReelsActiveState(index) {
  state.reelsIndex = index;
  const total = state.reelsStories.length;
  const isEnd = index >= total;
  const currentStory = !isEnd ? state.reelsStories[index] : null;

  if (total === 0) return;

  els.reelsCounter.textContent = isEnd
    ? `DONE · ${String(total).padStart(2, "0")}`
    : `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;

  // Update progress rail segments
  const segs = els.reelsProgressRail.querySelectorAll(".reels-seg");
  segs.forEach((seg, i) => {
    seg.classList.toggle("is-past", i < index);
    seg.classList.toggle("is-current", i === index);
    seg.classList.remove("is-auto");
    if (i === index && state.autoSeconds > 0 && !isEnd) {
      // Force reflow so CSS bar restarts cleanly
      void seg.offsetWidth;
      seg.style.setProperty("--auto-duration", `${state.autoSeconds}s`);
      seg.classList.add("is-auto");
    }
  });

  // Update Bottom Topic Jump Dock highlight
  const activeTopic = currentStory?.topic || null;
  els.reelsTopicDock.querySelectorAll(".reels-dock-pill").forEach((pill) => {
    pill.classList.toggle("is-active", pill.dataset.dockTopic === activeTopic);
  });

  if (currentStory) {
    markRead(currentStory.id);
    scheduleAutoAdvance();
  } else {
    stopAutoAdvance();
  }
}

function skipToNextTopic(fromIndex = state.reelsIndex) {
  const current = state.reelsStories[fromIndex];
  if (!current) return;
  const nextIdx = state.reelsStories.findIndex((s, i) => i > fromIndex && s.topic !== current.topic);
  if (nextIdx !== -1) {
    jumpToReel(nextIdx, true);
  } else {
    jumpToReel(state.reelsStories.length, true);
  }
}

function updateReelSaveButtons(storyId) {
  const isSaved = state.savedIds.has(storyId);
  document.querySelectorAll(`[data-reel-save="${CSS.escape(storyId)}"]`).forEach((btn) => {
    btn.classList.toggle("is-saved", isSaved);
    btn.textContent = isSaved ? "★ Saved" : "☆ Save";
  });
}

function cycleAutoAdvance() {
  const speeds = [0, 6, 10];
  const next = speeds[(speeds.indexOf(state.autoSeconds) + 1) % speeds.length];
  state.autoSeconds = next;
  els.reelsAutoLabel.textContent = next === 0 ? "Auto: Off" : `Auto: ${next}s`;
  els.reelsAutoBtn.classList.toggle("is-active", next > 0);
  syncReelsActiveState(state.reelsIndex);
}

function scheduleAutoAdvance() {
  stopAutoAdvance();
  if (state.autoSeconds <= 0 || state.mode !== "reels" || state.reelsPaused) return;
  if (state.reelsIndex >= state.reelsStories.length) return;
  state.autoTimer = setTimeout(() => {
    if (state.mode === "reels" && !state.reelsPaused) {
      jumpToReel(state.reelsIndex + 1, true);
    }
  }, state.autoSeconds * 1000);
}

function stopAutoAdvance() {
  if (state.autoTimer) {
    clearTimeout(state.autoTimer);
    state.autoTimer = null;
  }
}

/* ==========================================================================
   ARCHIVE DRAWER
   ========================================================================== */

function openArchive() {
  document.body.classList.add("drawer-open");
  els.archiveBackdrop.classList.remove("hidden");
  els.archiveDrawer.classList.remove("hidden");
  els.archiveSearchInput.value = "";
  renderArchiveList();
  els.archiveSearchInput.focus();
}

function closeArchive() {
  document.body.classList.remove("drawer-open");
  els.archiveBackdrop.classList.add("hidden");
  els.archiveDrawer.classList.add("hidden");
}

function renderArchiveList(filterText = "") {
  const issues = state.index?.issues || [];
  els.archiveCountBadge.textContent = String(issues.length);

  const q = filterText.trim().toLowerCase();
  const filtered = q
    ? issues.filter(
        (item) =>
          item.date.includes(q) ||
          formatLongDate(item.date).toLowerCase().includes(q) ||
          (item.leadTitle || "").toLowerCase().includes(q)
      )
    : issues;

  if (filtered.length === 0) {
    els.archiveList.innerHTML = `<div class="status-banner">No archived editions match "${escapeHtml(filterText)}".</div>`;
    return;
  }

  els.archiveList.innerHTML = filtered
    .map((item) => {
      const isActive = item.date === state.activeDate;
      return `
        <button type="button" class="archive-item ${isActive ? "is-active" : ""}" data-archive-date="${escapeHtml(item.date)}">
          <div class="archive-item-meta mono-meta">
            <span>EDITION #${String(item.edition).padStart(2, "0")} · ${escapeHtml(formatShortDate(item.date))}</span>
            <span>${item.storyCount} stories</span>
          </div>
          <div class="archive-item-title">${escapeHtml(item.leadTitle)}</div>
        </button>
      `;
    })
    .join("");
}

/* ==========================================================================
   Event Listeners
   ========================================================================== */

function bindEvents() {
  els.themeToggleBtn.addEventListener("click", toggleTheme);
  els.archiveOpenBtn.addEventListener("click", openArchive);
  els.archiveCloseBtn.addEventListener("click", closeArchive);
  els.archiveBackdrop.addEventListener("click", closeArchive);

  els.archiveSearchInput.addEventListener("input", (e) => renderArchiveList(e.target.value));
  els.archiveList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-archive-date]");
    if (!btn) return;
    const date = btn.dataset.archiveDate;
    closeArchive();
    loadEdition(date);
  });

  els.modeBriefBtn.addEventListener("click", () => {
    if (state.mode === "reels") closeReels();
  });
  els.modeReelsBtn.addEventListener("click", () => openReels({ deckMode: "all" }));
  els.launchReelsHeroBtn.addEventListener("click", () => openReels({ deckMode: "all" }));
  els.launchTop5ReelsBtn.addEventListener("click", () => openReels({ deckMode: "top5" }));

  els.topicFilterList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-topic]");
    if (!btn) return;
    state.activeTopic = btn.dataset.topic;
    renderBriefFilters();
    renderLeadStory();
    renderStorySections();
  });

  els.storySearchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderLeadStory();
    renderStorySections();
  });

  // Delegated clicks inside Brief view
  document.getElementById("brief-view").addEventListener("click", (e) => {
    const readLink = e.target.closest("[data-read-id]");
    if (readLink) markRead(readLink.dataset.readId);

    const saveBtn = e.target.closest("[data-save-id]");
    if (saveBtn) toggleSave(saveBtn.dataset.saveId);

    const reelBtn = e.target.closest("[data-open-reel-id]");
    if (reelBtn) openReels({ deckMode: "all", startStoryId: reelBtn.dataset.openReelId });

    const topicReelsBtn = e.target.closest("[data-reels-topic]");
    if (topicReelsBtn) openReels({ deckMode: "all", startTopic: topicReelsBtn.dataset.reelsTopic });
  });

  // Reels chrome controls
  els.reelsCloseBtn.addEventListener("click", closeReels);
  els.reelsPrevBtn.addEventListener("click", () => jumpToReel(state.reelsIndex - 1, true));
  els.reelsNextBtn.addEventListener("click", () => jumpToReel(state.reelsIndex + 1, true));
  els.reelsSkipTopicBtn.addEventListener("click", () => skipToNextTopic(state.reelsIndex));
  els.reelsAutoBtn.addEventListener("click", cycleAutoAdvance);

  els.reelsProgressRail.addEventListener("click", (e) => {
    const seg = e.target.closest("[data-reel-jump]");
    if (!seg) return;
    jumpToReel(Number(seg.dataset.reelJump), true);
  });

  els.reelsTopicDock.addEventListener("click", (e) => {
    const pill = e.target.closest("[data-dock-idx]");
    if (!pill) return;
    jumpToReel(Number(pill.dataset.dockIdx), true);
  });

  document.querySelector(".reels-deck-modes").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-deck]");
    if (!btn) return;
    state.reelsDeckMode = btn.dataset.deck;
    updateReelsModePills();
    renderReelsDeck();
    jumpToReel(0, false);
  });

  // Delegated clicks inside Reels track
  els.reelsTrack.addEventListener("click", async (e) => {
    const saveBtn = e.target.closest("[data-reel-save]");
    if (saveBtn) {
      toggleSave(saveBtn.dataset.reelSave);
      return;
    }

    const shareBtn = e.target.closest("[data-reel-share]");
    if (shareBtn) {
      const url = shareBtn.dataset.reelShare;
      const title = shareBtn.dataset.reelTitle;
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch {
          // user cancelled
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link copied to clipboard");
      } catch {
        showToast("Link ready in browser");
      }
      return;
    }

    const skipBtn = e.target.closest("[data-skip-topic-from]");
    if (skipBtn) {
      skipToNextTopic(Number(skipBtn.dataset.skipTopicFrom));
      return;
    }

    const switchDeck = e.target.closest("[data-switch-deck]");
    if (switchDeck) {
      state.reelsDeckMode = switchDeck.dataset.switchDeck;
      updateReelsModePills();
      renderReelsDeck();
      jumpToReel(0, false);
      return;
    }

    if (e.target.closest("#reels-empty-close")) {
      closeReels();
      return;
    }

    const endBtn = e.target.closest("[data-end-action]");
    if (endBtn) {
      const action = endBtn.dataset.endAction;
      if (action === "brief") closeReels();
      if (action === "restart") jumpToReel(0, true);
      if (action === "prev-edition" && endBtn.dataset.date) {
        await loadEdition(endBtn.dataset.date);
        renderReelsDeck();
        jumpToReel(0, false);
      }
    }
  });

  // Sync Reels index smoothly on scroll-snap settle
  let scrollDebounce = null;
  els.reelsTrack.addEventListener(
    "scroll",
    () => {
      clearTimeout(scrollDebounce);
      scrollDebounce = setTimeout(() => {
        const slideHeight = els.reelsTrack.clientHeight || window.innerHeight;
        const idx = Math.round(els.reelsTrack.scrollTop / slideHeight);
        if (idx !== state.reelsIndex) {
          syncReelsActiveState(idx);
        }
      }, 65);
    },
    { passive: true }
  );

  // Fast crisp wheel-stepping on desktop (prevents double-skipping on trackpads)
  let wheelLock = false;
  els.reelsTrack.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaY) < 18) return;
      e.preventDefault();
      if (wheelLock) return;
      wheelLock = true;
      const dir = e.deltaY > 0 ? 1 : -1;
      jumpToReel(state.reelsIndex + dir, true);
      setTimeout(() => {
        wheelLock = false;
      }, 280);
    },
    { passive: false }
  );

  // Hold to pause auto-advance
  els.reelsTrack.addEventListener("pointerdown", () => {
    if (state.autoSeconds > 0) {
      state.reelsPaused = true;
      els.reelsView.classList.add("is-paused");
      stopAutoAdvance();
    }
  });
  window.addEventListener("pointerup", () => {
    if (state.reelsPaused) {
      state.reelsPaused = false;
      els.reelsView.classList.remove("is-paused");
      scheduleAutoAdvance();
    }
  });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const inInput = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName);
    if (e.key === "Escape") {
      if (!els.archiveDrawer.classList.contains("hidden")) {
        closeArchive();
        return;
      }
      if (state.mode === "reels") {
        closeReels();
        return;
      }
    }
    if (inInput) return;

    if (state.mode === "reels") {
      if (e.key === "ArrowDown" || e.key === "j" || e.key === "J" || e.key === " ") {
        e.preventDefault();
        jumpToReel(state.reelsIndex + 1, true);
      } else if (e.key === "ArrowUp" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        jumpToReel(state.reelsIndex - 1, true);
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        skipToNextTopic(state.reelsIndex);
      } else if (e.key === "s" || e.key === "S") {
        const cur = state.reelsStories[state.reelsIndex];
        if (cur) toggleSave(cur.id);
      } else if (e.key === "o" || e.key === "O" || e.key === "Enter") {
        const cur = state.reelsStories[state.reelsIndex];
        if (cur) {
          markRead(cur.id);
          window.open(cur.url, "_blank", "noopener,noreferrer");
        }
      }
      return;
    }

    // Brief mode shortcuts
    if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      openReels({ deckMode: "all" });
    } else if (e.key === "a" || e.key === "A") {
      e.preventDefault();
      openArchive();
    } else if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      toggleTheme();
    } else if (e.key === "/") {
      e.preventDefault();
      els.storySearchInput.focus();
    }
  });
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */

async function init() {
  initTheme();
  bindEvents();

  try {
    state.index = await fetchIndex();
    const requestedDate = getDateFromUrl();
    const validRequested = state.index.issues.some((i) => i.date === requestedDate);
    const initialDate = validRequested ? requestedDate : state.index.latestDate;

    if (!initialDate) {
      els.briefStatus.textContent = "No morning editions published yet.";
      els.briefStatus.classList.remove("hidden");
      return;
    }

    await loadEdition(initialDate);

    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "reels") {
      openReels({ deckMode: "all" });
    }
  } catch (err) {
    els.briefStatus.textContent = `Could not initialize The Morning Brief: ${err.message}`;
    els.briefStatus.classList.remove("hidden");
  }
}

init();
