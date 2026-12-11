(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.viewerStyles = factory;
  const api = factory();
  root.RechDoc.viewerStyles = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createViewerStylesModule() {
  const VIEWER_CSS = `
:root, [data-theme="light"] {
  --bg-app: #f8fafc;
  --bg-surface: #ffffff;
  --bg-subtle: #f1f5f9;
  --bg-hover: #e2e8f0;
  --border-color: #e2e8f0;
  --border-strong: #cbd5e1;
  --text-primary: #0f172a;
  --text-secondary: #475569;
  --text-muted: #64748b;
  --accent: #2563eb;
  --accent-soft: rgba(37, 99, 235, 0.12);
  --match-bg: #fef08a;
  --match-fg: #713f12;
  --active-ring: #f59e0b;
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
  --shadow-md: 0 6px 20px rgba(15, 23, 42, 0.1);
  --code-bg: rgba(15, 23, 42, 0.06);
  --canvas-dots: rgba(148, 163, 184, 0.25);
}

[data-theme="dark"] {
  --bg-app: #0b1120;
  --bg-surface: #111827;
  --bg-subtle: #1e293b;
  --bg-hover: #334155;
  --border-color: #1e293b;
  --border-strong: #334155;
  --text-primary: #f1f5f9;
  --text-secondary: #cbd5e1;
  --text-muted: #94a3b8;
  --accent: #3b82f6;
  --accent-soft: rgba(59, 130, 246, 0.18);
  --match-bg: #854d0e;
  --match-fg: #fef9c3;
  --active-ring: #fbbf24;
  --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.35);
  --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.45);
  --code-bg: rgba(148, 163, 184, 0.16);
  --canvas-dots: rgba(148, 163, 184, 0.14);
}

.rd-viewer-shell {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  background: var(--bg-app);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  overflow: hidden;
}

.rd-viewer-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-color);
  z-index: 20;
}

.rd-search-box {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1 1 260px;
  max-width: 440px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  padding: 3px 8px;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.rd-search-box:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.rd-search-icon {
  color: var(--text-muted);
  font-size: 13px;
  flex-shrink: 0;
}

.rd-search-input {
  border: none;
  background: transparent;
  color: var(--text-primary);
  font-size: 13px;
  outline: none;
  width: 100%;
  min-width: 100px;
  padding: 4px 2px;
}

.rd-search-count {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  padding: 0 4px;
  font-variant-numeric: tabular-nums;
}

.rd-btn-group {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 7px;
  overflow: hidden;
  background: var(--bg-surface);
}

.rd-btn-group .rd-btn {
  border: none;
  border-radius: 0;
  border-right: 1px solid var(--border-color);
}

.rd-btn-group .rd-btn:last-child {
  border-right: none;
}

.rd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 5px 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
  background: var(--bg-surface);
  border: 1px solid var(--border-strong);
  border-radius: 7px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.12s, color 0.12s, border-color 0.12s;
}

.rd-btn:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.rd-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.rd-btn.is-active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: var(--accent);
}

.rd-btn-icon {
  padding: 3px 6px;
  border: none;
  background: transparent;
  color: var(--text-muted);
  border-radius: 5px;
  cursor: pointer;
  font-size: 12px;
  line-height: 1;
}

.rd-btn-icon:hover:not(:disabled) {
  background: var(--bg-hover);
  color: var(--text-primary);
}

.rd-btn-icon:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.rd-viewer-body {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.rd-drawer {
  width: 300px;
  max-width: 85vw;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  z-index: 15;
  flex-shrink: 0;
}

.rd-drawer.hidden {
  display: none;
}

.rd-drawer-tabs {
  display: flex;
  border-bottom: 1px solid var(--border-color);
  padding: 6px 8px 0;
  gap: 4px;
}

.rd-drawer-tab {
  flex: 1;
  padding: 7px 8px;
  font-size: 12px;
  font-weight: 600;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: var(--text-muted);
  cursor: pointer;
}

.rd-drawer-tab.is-active {
  color: var(--accent);
  border-bottom-color: var(--accent);
}

.rd-drawer-content {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
}

.rd-result-item {
  width: 100%;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 8px;
  padding: 8px 10px;
  margin-bottom: 4px;
  cursor: pointer;
  color: var(--text-primary);
  display: block;
}

.rd-result-item:hover {
  background: var(--bg-subtle);
}

.rd-result-item.is-active {
  background: var(--accent-soft);
  border-color: var(--accent);
}

.rd-result-path {
  font-size: 11px;
  color: var(--text-muted);
  margin-bottom: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rd-result-title {
  font-size: 13px;
  line-height: 1.35;
}

.rd-outline-item {
  width: 100%;
  text-align: left;
  background: transparent;
  border: none;
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 12.5px;
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
}

.rd-outline-item:hover {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.rd-outline-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.rd-outline-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rd-empty-note {
  padding: 20px 12px;
  text-align: center;
  font-size: 12.5px;
  color: var(--text-muted);
}

/* Mind map viewport & SVG */
.mm-viewport {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  outline: none;
  background-color: var(--bg-app);
  background-image: radial-gradient(var(--canvas-dots) 1px, transparent 1px);
  background-size: 20px 20px;
}

.mm-svg {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  user-select: none;
}

.mm-svg.is-panning {
  cursor: grabbing;
}

.mm-measurer {
  position: fixed;
  left: -99999px;
  top: -99999px;
  visibility: hidden;
  pointer-events: none;
  width: max-content;
}

.mm-measurer .mm-node-card {
  width: fit-content;
  height: auto;
}

.mm-node-fo {
  overflow: visible;
}

.mm-node-card {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  width: 100%;
  min-height: 100%;
  height: auto;
  padding: 5px 10px;
  box-sizing: border-box;
  background: var(--bg-surface);
  color: var(--text-primary);
  border: 1.5px solid var(--branch-color, var(--border-strong));
  border-radius: 9px;
  box-shadow: var(--shadow-sm);
  font-size: 13px;
  line-height: 1.38;
  cursor: pointer;
  transition: box-shadow 0.15s, opacity 0.15s, transform 0.12s;
}

.mm-node-card:hover {
  box-shadow: var(--shadow-md);
}

.mm-node-card.is-root {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
  font-weight: 700;
  font-size: 15px;
  padding: 8px 16px;
  border-radius: 12px;
  justify-content: center;
}

.mm-node-card.is-depth-1 {
  font-weight: 600;
  font-size: 13.5px;
}

.mm-node-group.is-selected .mm-node-card {
  box-shadow: 0 0 0 3px var(--accent-soft), var(--shadow-md);
}

.mm-node-group.is-match .mm-node-card {
  border-color: var(--active-ring);
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.35), var(--shadow-sm);
}

.mm-node-group.is-active-match .mm-node-card {
  border-color: var(--active-ring);
  box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.6), var(--shadow-md);
}

.mm-node-group.is-dimmed,
.mm-link.is-dimmed {
  opacity: 0.22;
}

.mm-node-content {
  word-break: break-word;
  overflow-wrap: break-word;
}

.mm-node-content a {
  color: var(--accent);
  text-decoration: underline;
}

.mm-node-card.is-root .mm-node-content a {
  color: #dbeafe;
}

.mm-node-content code {
  background: var(--code-bg);
  padding: 1px 4px;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.88em;
}

.mm-node-content pre.md-code-block {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.4;
  white-space: pre-wrap;
}

.md-tag {
  display: inline-block;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 0.85em;
  font-weight: 600;
  cursor: pointer;
}

.mm-node-card.is-root .md-tag {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

mark.search-hl, mark.md-hl {
  background: var(--match-bg);
  color: var(--match-fg);
  padding: 0;
  border-radius: 2px;
}

.mm-checkbox {
  width: 15px;
  height: 15px;
  margin-top: 2px;
  border-radius: 4px;
  border: 1.6px solid var(--border-strong);
  background: var(--bg-surface);
  flex-shrink: 0;
  cursor: pointer;
  position: relative;
  padding: 0;
}

.mm-checkbox.is-done {
  background: #10b981;
  border-color: #10b981;
}

.mm-checkbox.is-done::after {
  content: "";
  position: absolute;
  left: 4px;
  top: 1px;
  width: 4px;
  height: 8px;
  border: solid #ffffff;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.mm-fold-btn {
  cursor: pointer;
}

.mm-fold-btn:hover circle {
  transform: scale(1.12);
}

.mm-fold-label {
  font-size: 10px;
  font-weight: 700;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.mm-inline-editor {
  width: 100%;
  min-width: 120px;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  padding: 0;
}

.mm-node-actions {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px;
  background: var(--bg-surface);
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  box-shadow: var(--shadow-md);
  z-index: 30;
  white-space: nowrap;
}

.mm-node-actions.hidden {
  display: none;
}

.mm-node-actions button {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 500;
  padding: 4px 7px;
  border-radius: 5px;
  cursor: pointer;
  white-space: nowrap;
}

.mm-node-actions button:hover:not(:disabled) {
  background: var(--bg-subtle);
  color: var(--text-primary);
}

.mm-node-actions button.danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

.mm-node-actions button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.rd-viewer-status {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--bg-surface);
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-sm);
  font-size: 11.5px;
  color: var(--text-muted);
  pointer-events: none;
}

@media (max-width: 720px) {
  .rd-drawer {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    box-shadow: var(--shadow-md);
  }
}

@media print {
  .rd-viewer-toolbar, .rd-drawer, .rd-viewer-status, .mm-node-actions {
    display: none !important;
  }
  .mm-viewport {
    background: #ffffff !important;
  }
}
`;

  function injectViewerStyles(doc = document) {
    if (!doc || doc.getElementById('rechdoc-viewer-styles')) return;
    const style = doc.createElement('style');
    style.id = 'rechdoc-viewer-styles';
    style.textContent = VIEWER_CSS;
    doc.head.appendChild(style);
  }

  return {
    VIEWER_CSS,
    injectViewerStyles,
  };
});
