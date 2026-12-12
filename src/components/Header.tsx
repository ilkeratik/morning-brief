import type { Theme } from "../hooks/useTheme";
import type { ViewMode } from "../types/brief";

interface HeaderProps {
  mode: ViewMode;
  theme: Theme;
  archiveCount: number;
  onOpenArchive: () => void;
  onChangeMode: (mode: ViewMode) => void;
  onToggleTheme: () => void;
}

export function Header({
  mode,
  theme,
  archiveCount,
  onOpenArchive,
  onChangeMode,
  onToggleTheme
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="header-left">
          <button
            type="button"
            className="btn-ghost"
            onClick={onOpenArchive}
            aria-label="Open archive"
            title="Browse past editions (A)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="4" rx="1" />
              <path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" />
              <path d="M10 12h4" />
            </svg>
            <span>Archive</span>
            <span className="pill-count">{archiveCount}</span>
          </button>
        </div>

        <nav className="view-switcher" role="tablist" aria-label="Reading mode">
          <button
            type="button"
            role="tab"
            className={`view-tab ${mode === "brief" ? "is-active" : ""}`}
            aria-selected={mode === "brief"}
            onClick={() => onChangeMode("brief")}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h10" />
            </svg>
            <span>Brief</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`view-tab ${mode === "reels" ? "is-active" : ""}`}
            aria-selected={mode === "reels"}
            onClick={() => onChangeMode("reels")}
            title="Fast swipe mode (R)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="6" y="3" width="12" height="18" rx="2.5" />
              <path d="M10 9l5 3-5 3V9z" />
            </svg>
            <span>Reels</span>
            <span className="kbd-hint">R</span>
          </button>
        </nav>

        <div className="header-right">
          <button
            type="button"
            className="btn-icon"
            onClick={onToggleTheme}
            aria-label="Toggle dark mode"
            title="Toggle theme (T)"
          >
            {theme === "dark" ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
