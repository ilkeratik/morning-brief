import { useEffect, useMemo, useRef, useState } from "react";
import type { ArchiveSummary } from "../types/brief";
import { formatLongDate, formatShortDate, pad2 } from "../utils/format";

interface ArchiveDrawerProps {
  isOpen: boolean;
  issues: ArchiveSummary[];
  activeDate: string | null;
  onSelectDate: (date: string) => void;
  onClose: () => void;
}

export function ArchiveDrawer({
  isOpen,
  issues,
  activeDate,
  onSelectDate,
  onClose
}: ArchiveDrawerProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      inputRef.current?.focus();
    }
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return issues;
    return issues.filter(
      (item) =>
        item.date.includes(q) ||
        formatLongDate(item.date).toLowerCase().includes(q) ||
        item.leadTitle.toLowerCase().includes(q)
    );
  }, [issues, query]);

  if (!isOpen) return null;

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} aria-hidden="true" />
      <aside
        className="archive-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Morning Brief Archive"
      >
        <div className="drawer-header">
          <div>
            <span className="mono-meta">BACK ISSUES</span>
            <h2 className="drawer-title">Daily Archive</h2>
          </div>
          <button
            type="button"
            className="btn-icon drawer-close-btn"
            onClick={onClose}
            aria-label="Close archive"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="drawer-search-wrap">
          <input
            ref={inputRef}
            type="search"
            className="search-input"
            placeholder="Filter editions by date or headline…"
            aria-label="Filter archive editions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="archive-list">
          {filtered.length === 0 ? (
            <div className="status-banner">No archived editions match "{query}".</div>
          ) : (
            filtered.map((item) => {
              const isActive = item.date === activeDate;
              return (
                <button
                  key={item.date}
                  type="button"
                  className={`archive-item ${isActive ? "is-active" : ""}`}
                  onClick={() => {
                    onSelectDate(item.date);
                    onClose();
                  }}
                >
                  <div className="archive-item-meta mono-meta">
                    <span>
                      EDITION #{pad2(item.edition)} · {formatShortDate(item.date)}
                    </span>
                    <span>{item.storyCount} stories</span>
                  </div>
                  <div className="archive-item-title">{item.leadTitle}</div>
                </button>
              );
            })
          )}
        </div>
      </aside>
    </>
  );
}
