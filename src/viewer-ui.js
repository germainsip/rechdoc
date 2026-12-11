(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.viewerUi = factory;
  const api = factory();
  root.RechDoc.viewerUi = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createViewerUiModule() {
  function mountViewer(container, options = {}) {
    const { parseMarkdown, escapeHtml } = globalThis.RechDoc.parser;
    const { searchMindMap, highlightHtml } = globalThis.RechDoc.search;
    const { MindMapRenderer } = globalThis.RechDoc.renderer;
    const { PALETTE } = globalThis.RechDoc.layout;
    const { injectViewerStyles } = globalThis.RechDoc.viewerStyles;

    injectViewerStyles(document);

    const editable = Boolean(options.editable);
    const showThemeBtn = options.showThemeBtn !== false;
    let theme = options.theme || 'light';
    let currentAst = null;
    let currentMarkdown = options.markdown || '';
    let searchResult = { tokens: [], matches: [], matchIds: new Set(), visibleFilterIds: null };
    let activeMatchIdx = -1;
    let filterMode = false;
    let drawerOpen = false;
    let drawerTab = 'results'; // 'results' | 'outline'

    container.innerHTML = `
      <div class="rd-viewer-shell" data-theme="${escapeHtml(theme)}">
        <div class="rd-viewer-toolbar">
          <div class="rd-search-box" role="search">
            <span class="rd-search-icon" aria-hidden="true">🔍</span>
            <input type="text" class="rd-search-input" placeholder="Rechercher dans la carte (/, Ctrl+F)..." aria-label="Rechercher dans la carte mentale" />
            <span class="rd-search-count"></span>
            <button type="button" class="rd-btn-icon" data-role="prev-match" title="Résultat précédent (Shift+Entrée)" disabled>↑</button>
            <button type="button" class="rd-btn-icon" data-role="next-match" title="Résultat suivant (Entrée)" disabled>↓</button>
            <button type="button" class="rd-btn-icon" data-role="clear-search" title="Effacer la recherche" hidden>✕</button>
          </div>

          <button type="button" class="rd-btn" data-role="toggle-filter" title="Afficher uniquement les branches correspondantes">
            Filtrer
          </button>

          <button type="button" class="rd-btn" data-role="toggle-drawer" title="Ouvrir la liste des résultats et le plan">
            Plan & Résultats
          </button>

          <div class="rd-btn-group" role="group" aria-label="Disposition">
            <button type="button" class="rd-btn is-active" data-layout="tree" title="Disposition arbre horizontal">Arbre</button>
            <button type="button" class="rd-btn" data-layout="bilateral" title="Disposition bilatérale centrée">Bilatérale</button>
          </div>

          <div class="rd-btn-group" role="group" aria-label="Déplier / Replier">
            <button type="button" class="rd-btn" data-role="expand-all" title="Tout déplier">Déplier</button>
            <button type="button" class="rd-btn" data-role="collapse-all" title="Tout replier">Replier</button>
          </div>

          <div class="rd-btn-group" role="group" aria-label="Zoom">
            <button type="button" class="rd-btn" data-role="zoom-out" title="Zoom arrière">−</button>
            <button type="button" class="rd-btn" data-role="fit-view" title="Ajuster à l'écran">Ajuster</button>
            <button type="button" class="rd-btn" data-role="zoom-in" title="Zoom avant">+</button>
          </div>

          ${
            showThemeBtn
              ? '<button type="button" class="rd-btn" data-role="toggle-theme" title="Changer de thème">Thème</button>'
              : ''
          }
          <div class="rd-extra-actions" style="display:flex;gap:6px;align-items:center;"></div>
        </div>

        <div class="rd-viewer-body">
          <aside class="rd-drawer hidden" aria-label="Navigation et recherche">
            <div class="rd-drawer-tabs">
              <button type="button" class="rd-drawer-tab is-active" data-tab="results">Résultats (0)</button>
              <button type="button" class="rd-drawer-tab" data-tab="outline">Plan</button>
            </div>
            <div class="rd-drawer-content"></div>
          </aside>
          <div class="rd-canvas-host" style="flex:1;display:flex;min-width:0;min-height:0;position:relative;"></div>
          <div class="rd-viewer-status"></div>
        </div>
      </div>
    `;

    const shell = container.querySelector('.rd-viewer-shell');
    const searchInput = container.querySelector('.rd-search-input');
    const searchCount = container.querySelector('.rd-search-count');
    const prevBtn = container.querySelector('[data-role="prev-match"]');
    const nextBtn = container.querySelector('[data-role="next-match"]');
    const clearBtn = container.querySelector('[data-role="clear-search"]');
    const filterBtn = container.querySelector('[data-role="toggle-filter"]');
    const drawerBtn = container.querySelector('[data-role="toggle-drawer"]');
    const drawer = container.querySelector('.rd-drawer');
    const drawerTabs = container.querySelectorAll('.rd-drawer-tab');
    const drawerContent = container.querySelector('.rd-drawer-content');
    const canvasHost = container.querySelector('.rd-canvas-host');
    const statusEl = container.querySelector('.rd-viewer-status');
    const extraSlot = container.querySelector('.rd-extra-actions');
    const layoutBtns = container.querySelectorAll('[data-layout]');

    const renderer = new MindMapRenderer(canvasHost, {
      editable,
      layoutMode: options.layoutMode || 'tree',
      onNodeEdit: options.onNodeEdit,
      onAddChild: options.onAddChild,
      onAddSibling: options.onAddSibling,
      onDeleteNode: options.onDeleteNode,
      onToggleCheckbox: options.onToggleCheckbox,
      onSelectNode: options.onSelectNode,
      onTagClick: (tag) => {
        searchInput.value = tag;
        runSearch(tag, true);
      },
      onViewChange: (t) => updateStatus(t),
    });

    function updateStatus(t) {
      if (!currentAst) return;
      const pct = Math.round((t?.scale || 1) * 100);
      statusEl.textContent = `${currentAst.totalNodes} nœuds · ${pct}%`;
    }

    function updateLayoutButtons() {
      for (const btn of layoutBtns) {
        btn.classList.toggle('is-active', btn.dataset.layout === renderer.layoutMode);
      }
    }

    function renderDrawer() {
      const resultsTab = container.querySelector('[data-tab="results"]');
      if (resultsTab) {
        resultsTab.textContent = `Résultats (${searchResult.matches.length})`;
      }
      if (!drawerOpen) return;

      if (drawerTab === 'results') {
        if (!searchResult.tokens.length) {
          drawerContent.innerHTML =
            '<div class="rd-empty-note">Saisissez un mot-clé ci-dessus pour rechercher dans toute la carte mentale (y compris les branches repliées).</div>';
          return;
        }
        if (!searchResult.matches.length) {
          drawerContent.innerHTML = `<div class="rd-empty-note">Aucun résultat pour « ${escapeHtml(searchInput.value)} ».</div>`;
          return;
        }
        drawerContent.innerHTML = '';
        searchResult.matches.forEach((m, idx) => {
          const item = document.createElement('button');
          item.type = 'button';
          item.className = `rd-result-item ${idx === activeMatchIdx ? 'is-active' : ''}`;
          const breadcrumb = m.path.slice(0, -1).join(' › ');
          item.innerHTML = `
            <div class="rd-result-path">${escapeHtml(breadcrumb || 'Racine')}</div>
            <div class="rd-result-title">${highlightHtml(m.node.html, searchResult.tokens)}</div>
          `;
          item.addEventListener('click', () => {
            goToMatch(idx);
          });
          drawerContent.appendChild(item);
        });
      } else {
        if (!currentAst?.root) return;
        drawerContent.innerHTML = '';
        const walk = (node, colorIdx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'rd-outline-item';
          btn.style.paddingLeft = `${8 + node.depth * 14}px`;
          const dotColor = node.depth === 0 ? 'var(--accent)' : PALETTE[colorIdx % PALETTE.length];
          const isMatch = searchResult.matchIds.has(node.id);
          btn.innerHTML = `
            <span class="rd-outline-dot" style="background:${dotColor}"></span>
            <span class="rd-outline-text">${
              searchResult.tokens.length && isMatch
                ? highlightHtml(escapeHtml(node.plainText), searchResult.tokens)
                : escapeHtml(node.plainText)
            }</span>
          `;
          btn.addEventListener('click', () => {
            renderer.focusNode(node.id);
          });
          drawerContent.appendChild(btn);

          (node.children || []).forEach((c, idx) => {
            const nextColor = node.depth === 0 ? idx : colorIdx;
            walk(c, nextColor);
          });
        };
        walk(currentAst.root, 0);
      }
    }

    function syncSearchUi() {
      const hasQuery = searchResult.tokens.length > 0;
      const total = searchResult.matches.length;
      clearBtn.hidden = !hasQuery;
      prevBtn.disabled = total === 0;
      nextBtn.disabled = total === 0;

      if (!hasQuery) {
        searchCount.textContent = '';
      } else if (total === 0) {
        searchCount.textContent = '0 / 0';
      } else {
        searchCount.textContent = `${activeMatchIdx + 1} / ${total}`;
      }

      const activeId =
        activeMatchIdx >= 0 && searchResult.matches[activeMatchIdx]
          ? searchResult.matches[activeMatchIdx].nodeId
          : null;

      renderer.setSearchState({
        tokens: searchResult.tokens,
        matchIds: searchResult.matchIds,
        activeNodeId: activeId,
        filterMode,
        visibleFilterIds: searchResult.visibleFilterIds,
      });

      renderDrawer();
    }

    function goToMatch(index) {
      if (!searchResult.matches.length) return;
      const total = searchResult.matches.length;
      activeMatchIdx = ((index % total) + total) % total;
      const match = searchResult.matches[activeMatchIdx];
      syncSearchUi();
      renderer.focusNode(match.nodeId);
    }

    function runSearch(query, jumpToFirst = false) {
      if (!currentAst) return;
      searchResult = searchMindMap(currentAst.root, query);
      activeMatchIdx = searchResult.matches.length > 0 ? 0 : -1;

      if (searchResult.tokens.length > 0 && !drawerOpen && options.autoOpenResultsDrawer) {
        setDrawerOpen(true, 'results');
      }

      syncSearchUi();
      if (jumpToFirst && searchResult.matches.length > 0) {
        renderer.focusNode(searchResult.matches[0].nodeId);
      } else if (filterMode) {
        renderer.fitToView();
      }
    }

    function setDrawerOpen(open, tab) {
      drawerOpen = open;
      if (tab) drawerTab = tab;
      drawer.classList.toggle('hidden', !drawerOpen);
      drawerBtn.classList.toggle('is-active', drawerOpen);
      for (const t of drawerTabs) {
        t.classList.toggle('is-active', t.dataset.tab === drawerTab);
      }
      renderDrawer();
    }

    function setTheme(nextTheme) {
      theme = nextTheme === 'dark' ? 'dark' : 'light';
      shell.setAttribute('data-theme', theme);
      if (options.onThemeChange) options.onThemeChange(theme);
    }

    function setMarkdown(markdown, { fit = false, resetFold = false } = {}) {
      currentMarkdown = markdown;
      currentAst = parseMarkdown(markdown);
      renderer.setAst(currentAst, { resetFold });
      updateLayoutButtons();
      updateStatus(renderer.transform);
      if (searchInput.value.trim()) {
        runSearch(searchInput.value, false);
      } else {
        renderDrawer();
      }
      if (fit) {
        requestAnimationFrame(() => renderer.fitToView(48, false));
      }
    }

    // Event bindings
    searchInput.addEventListener('input', () => {
      runSearch(searchInput.value, false);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          goToMatch(activeMatchIdx - 1);
        } else if (activeMatchIdx === -1 && searchResult.matches.length > 0) {
          goToMatch(0);
        } else {
          goToMatch(activeMatchIdx + 1);
        }
      } else if (e.key === 'Escape') {
        searchInput.value = '';
        filterMode = false;
        filterBtn.classList.remove('is-active');
        runSearch('', false);
        searchInput.blur();
      }
    });

    prevBtn.addEventListener('click', () => goToMatch(activeMatchIdx - 1));
    nextBtn.addEventListener('click', () => goToMatch(activeMatchIdx + 1));
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      filterMode = false;
      filterBtn.classList.remove('is-active');
      runSearch('', false);
      searchInput.focus();
    });

    filterBtn.addEventListener('click', () => {
      filterMode = !filterMode;
      filterBtn.classList.toggle('is-active', filterMode);
      syncSearchUi();
      renderer.fitToView();
    });

    drawerBtn.addEventListener('click', () => {
      setDrawerOpen(!drawerOpen);
    });

    for (const t of drawerTabs) {
      t.addEventListener('click', () => {
        setDrawerOpen(true, t.dataset.tab);
      });
    }

    for (const btn of layoutBtns) {
      btn.addEventListener('click', () => {
        renderer.setLayoutMode(btn.dataset.layout);
        updateLayoutButtons();
      });
    }

    container.querySelector('[data-role="expand-all"]').addEventListener('click', () => {
      renderer.expandAll();
      renderer.fitToView();
    });
    container.querySelector('[data-role="collapse-all"]').addEventListener('click', () => {
      renderer.collapseAll();
      renderer.fitToView();
    });
    container.querySelector('[data-role="zoom-in"]').addEventListener('click', () => renderer.zoomBy(1.2));
    container.querySelector('[data-role="zoom-out"]').addEventListener('click', () => renderer.zoomBy(0.83));
    container.querySelector('[data-role="fit-view"]').addEventListener('click', () => renderer.fitToView());

    const themeBtn = container.querySelector('[data-role="toggle-theme"]');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
      });
    }

    // Global shortcut `/` or Ctrl/Cmd+F when configured
    if (options.captureFindShortcut) {
      window.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          searchInput.focus();
          searchInput.select();
        } else if (
          e.key === '/' &&
          !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)
        ) {
          e.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      });
    }

    if (currentMarkdown) {
      setMarkdown(currentMarkdown, { fit: true, resetFold: true });
    }

    return {
      renderer,
      extraSlot,
      setMarkdown,
      setTheme,
      getTheme: () => theme,
      getAst: () => currentAst,
      focusSearch: () => {
        searchInput.focus();
        searchInput.select();
      },
      setDrawerOpen,
    };
  }

  return {
    mountViewer,
  };
});
