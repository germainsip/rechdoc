(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.renderer = factory;
  const api = factory();
  root.RechDoc.renderer = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createRendererModule() {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const XHTML_NS = 'http://www.w3.org/1999/xhtml';

  function createSvgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    return el;
  }

  class MindMapRenderer {
    constructor(container, options = {}) {
      this.container = container;
      this.editable = Boolean(options.editable);
      this.layoutMode = options.layoutMode || 'tree';
      this.callbacks = {
        onNodeEdit: options.onNodeEdit || (() => {}),
        onAddChild: options.onAddChild || (() => {}),
        onAddSibling: options.onAddSibling || (() => {}),
        onDeleteNode: options.onDeleteNode || (() => {}),
        onToggleCheckbox: options.onToggleCheckbox || (() => {}),
        onSelectNode: options.onSelectNode || (() => {}),
        onTagClick: options.onTagClick || (() => {}),
        onViewChange: options.onViewChange || (() => {}),
        onCollapseChange: options.onCollapseChange || (() => {}),
      };

      this.ast = null;
      this.layoutData = null;
      this.collapsedIds = new Set();
      this.selectedNodeId = null;
      this.editingNodeId = null;

      this.searchState = {
        tokens: [],
        matchIds: new Set(),
        activeNodeId: null,
        filterMode: false,
        visibleFilterIds: null,
      };

      this.transform = { x: 80, y: 200, scale: 1 };
      this.animFrame = null;
      this.measureCache = new Map();
      this.hasInitializedFold = false;

      this._initDom();
      this._bindEvents();
    }

    _initDom() {
      this.container.innerHTML = '';
      this.container.classList.add('mm-viewport');
      if (!this.container.hasAttribute('tabindex')) {
        this.container.setAttribute('tabindex', '0');
      }

      this.svg = createSvgEl('svg', {
        class: 'mm-svg',
        width: '100%',
        height: '100%',
      });

      this.stage = createSvgEl('g', { class: 'mm-stage' });
      this.linksLayer = createSvgEl('g', { class: 'mm-links-layer' });
      this.nodesLayer = createSvgEl('g', { class: 'mm-nodes-layer' });
      this.stage.appendChild(this.linksLayer);
      this.stage.appendChild(this.nodesLayer);
      this.svg.appendChild(this.stage);
      this.container.appendChild(this.svg);

      // Offscreen HTML measurer matching node styling
      this.measurer = document.createElement('div');
      this.measurer.className = 'mm-measurer';
      this.measurer.setAttribute('aria-hidden', 'true');
      this.container.appendChild(this.measurer);

      // Floating action bar for editable mode
      if (this.editable) {
        this.actionBar = document.createElement('div');
        this.actionBar.className = 'mm-node-actions hidden';
        this.actionBar.innerHTML = `
          <button type="button" data-action="edit" title="Éditer (F2)">Éditer</button>
          <button type="button" data-action="child" title="Ajouter enfant (Tab)">+ Enfant</button>
          <button type="button" data-action="sibling" title="Ajouter frère (Entrée)">+ Frère</button>
          <button type="button" data-action="fold" title="Replier / Déplier (Espace)">Replier</button>
          <button type="button" data-action="delete" class="danger" title="Supprimer (Suppr)">Suppr.</button>
        `;
        this.actionBar.addEventListener('pointerdown', (e) => e.stopPropagation());
        this.actionBar.addEventListener('click', (e) => {
          const btn = e.target.closest('button[data-action]');
          if (!btn || !this.selectedNodeId) return;
          const node = this.ast?.nodeMap[this.selectedNodeId];
          if (!node) return;
          const action = btn.dataset.action;
          if (action === 'edit') this.startInlineEdit(node.id);
          else if (action === 'child') this.callbacks.onAddChild(node);
          else if (action === 'sibling') this.callbacks.onAddSibling(node);
          else if (action === 'fold') this.toggleCollapse(node.id);
          else if (action === 'delete') this.callbacks.onDeleteNode(node);
        });
        this.container.appendChild(this.actionBar);
      }
    }

    _bindEvents() {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origX = 0;
      let origY = 0;
      let moved = false;

      this.svg.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('.mm-fold-btn, a, input, textarea, button, .mm-checkbox')) {
          return;
        }
        if (this.editingNodeId && !e.target.closest('.mm-inline-editor')) {
          // Clicking outside commits or lets blur handle it
          return;
        }
        dragging = true;
        moved = false;
        startX = e.clientX;
        startY = e.clientY;
        origX = this.transform.x;
        origY = this.transform.y;
        this.svg.classList.add('is-panning');
      });

      window.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        this.transform.x = origX + dx;
        this.transform.y = origY + dy;
        this._applyTransform();
      });

      window.addEventListener('pointerup', (e) => {
        if (!dragging) return;
        dragging = false;
        this.svg.classList.remove('is-panning');
        if (!moved && !e.target.closest('.mm-node-group')) {
          this.selectNode(null);
        }
      });

      // Mouse wheel zoom (anchored at cursor)
      this.svg.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const rect = this.svg.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;

          const factor = e.deltaY < 0 ? 1.1 : 0.91;
          const nextScale = Math.min(3.5, Math.max(0.18, this.transform.scale * factor));
          const ratio = nextScale / this.transform.scale;

          this.transform.x = mx - (mx - this.transform.x) * ratio;
          this.transform.y = my - (my - this.transform.y) * ratio;
          this.transform.scale = nextScale;
          this._applyTransform();
        },
        { passive: false }
      );

      // Double-click empty background to fit view
      this.svg.addEventListener('dblclick', (e) => {
        if (!e.target.closest('.mm-node-group')) {
          this.fitToView();
        }
      });

      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(() => {
          this._positionActionBar();
        });
        this._resizeObserver.observe(this.container);
      }

      // Keyboard navigation when canvas is focused
      this.container.addEventListener('keydown', (e) => {
        if (this.editingNodeId) return;
        if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

        if ((e.key === '+' || e.key === '=') && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          this.zoomBy(1.2);
          return;
        }
        if (e.key === '-' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          this.zoomBy(0.83);
          return;
        }
        if (e.key === '0' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          this.fitToView();
          return;
        }

        if (!this.selectedNodeId || !this.ast) return;
        const selected = this.ast.nodeMap[this.selectedNodeId];
        if (!selected) return;

        if (e.key === ' ') {
          e.preventDefault();
          if (selected.children.length > 0) this.toggleCollapse(selected.id);
        } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          this._navigateDirection(e.key);
        } else if (this.editable) {
          if (e.key === 'F2' || e.key === 'e') {
            e.preventDefault();
            this.startInlineEdit(selected.id);
          } else if (e.key === 'Tab') {
            e.preventDefault();
            this.callbacks.onAddChild(selected);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            this.callbacks.onAddSibling(selected);
          } else if ((e.key === 'Delete' || e.key === 'Backspace') && !selected.isRoot) {
            e.preventDefault();
            this.callbacks.onDeleteNode(selected);
          }
        }
      });
    }

    _navigateDirection(key) {
      if (!this.layoutData || !this.selectedNodeId) return;
      const current = this.layoutData.nodes.find((n) => n.id === this.selectedNodeId);
      if (!current) return;

      const parent = this._findLayoutParent(this.layoutData.root, current.id);
      if (key === 'ArrowRight') {
        if (current.dir === -1 && parent) {
          this.selectNode(parent.id);
        } else if (current.isCollapsed) {
          this.toggleCollapse(current.id);
        } else if (current.children.length > 0) {
          const rightChild = current.children.find((c) => c.dir !== -1) || current.children[0];
          this.selectNode(rightChild.id);
        }
      } else if (key === 'ArrowLeft') {
        if (current.depth === 0 && current.children.some((c) => c.dir === -1)) {
          const leftChild = current.children.find((c) => c.dir === -1);
          if (leftChild) this.selectNode(leftChild.id);
        } else if (current.dir === -1 && current.children.length > 0 && !current.isCollapsed) {
          this.selectNode(current.children[0].id);
        } else if (parent) {
          this.selectNode(parent.id);
        }
      } else if (key === 'ArrowUp' || key === 'ArrowDown') {
        if (!parent) return;
        const siblings = parent.children.filter((c) => c.dir === current.dir);
        const idx = siblings.findIndex((c) => c.id === current.id);
        if (idx === -1) return;
        const nextIdx = key === 'ArrowUp' ? Math.max(0, idx - 1) : Math.min(siblings.length - 1, idx + 1);
        if (siblings[nextIdx]) this.selectNode(siblings[nextIdx].id);
      }
    }

    _findLayoutParent(rootNode, targetId) {
      if (!rootNode) return null;
      for (const child of rootNode.children || []) {
        if (child.id === targetId) return rootNode;
        const found = this._findLayoutParent(child, targetId);
        if (found) return found;
      }
      return null;
    }

    _measureNode(node, maxWidth) {
      const key = `${node.depth}|${maxWidth}|${node.checkbox || ''}|${node.isCodeBlock ? '1' : '0'}|${node.rawText}`;
      if (this.measureCache.has(key)) {
        return this.measureCache.get(key);
      }

      const depthClass = node.depth === 0 ? 'is-root' : node.depth === 1 ? 'is-depth-1' : 'is-leaf';
      const maxW = node.isCodeBlock ? Math.max(maxWidth + 60, 320) : maxWidth;
      this.measurer.style.maxWidth = `${maxW}px`;

      const cbHtml = node.checkbox
        ? `<span class="mm-checkbox ${node.checkbox === 'done' ? 'is-done' : ''}"></span>`
        : '';

      this.measurer.innerHTML = `<div class="mm-node-card ${depthClass}">${cbHtml}<div class="mm-node-content">${node.html || '&nbsp;'}</div></div>`;
      const rect = this.measurer.firstElementChild.getBoundingClientRect();
      const size = {
        width: Math.max(48, Math.ceil(rect.width) + 6),
        height: Math.max(28, Math.ceil(rect.height) + 2),
      };
      if (this.measureCache.size > 2000) this.measureCache.clear();
      this.measureCache.set(key, size);
      return size;
    }

    setAst(ast, { resetFold = false } = {}) {
      this.ast = ast;
      if (resetFold || !this.hasInitializedFold) {
        this.collapsedIds.clear();
        this._collectInitialFold(ast.root);
        this.hasInitializedFold = true;
      } else {
        // Prune stale collapsed IDs that no longer exist
        for (const id of Array.from(this.collapsedIds)) {
          if (!ast.nodeMap[id]) this.collapsedIds.delete(id);
        }
      }
      if (ast.options && ast.options.layout && !this._userOverrodeLayout) {
        this.layoutMode = ast.options.layout === 'bilateral' ? 'bilateral' : 'tree';
      }
      this.render();
    }

    _collectInitialFold(node) {
      if (!node) return;
      if (node.payload?.fold && node.children?.length > 0) {
        this.collapsedIds.add(node.id);
      }
      for (const child of node.children || []) {
        this._collectInitialFold(child);
      }
    }

    setLayoutMode(mode) {
      this._userOverrodeLayout = true;
      this.layoutMode = mode === 'bilateral' ? 'bilateral' : 'tree';
      this.render();
      this.fitToView();
    }

    setSearchState(searchState) {
      this.searchState = {
        tokens: searchState?.tokens || [],
        matchIds: searchState?.matchIds || new Set(),
        activeNodeId: searchState?.activeNodeId || null,
        filterMode: Boolean(searchState?.filterMode),
        visibleFilterIds: searchState?.visibleFilterIds || null,
      };
      this.render();
    }

    toggleCollapse(nodeId) {
      if (this.collapsedIds.has(nodeId)) {
        this.collapsedIds.delete(nodeId);
      } else {
        this.collapsedIds.add(nodeId);
      }
      this.render();
      this.callbacks.onCollapseChange(this.collapsedIds);
    }

    expandAll() {
      this.collapsedIds.clear();
      this.render();
      this.callbacks.onCollapseChange(this.collapsedIds);
    }

    collapseAll() {
      if (!this.ast?.root) return;
      this.collapsedIds.clear();
      for (const child of this.ast.root.children || []) {
        if (child.children.length > 0) this.collapsedIds.add(child.id);
      }
      this.render();
      this.callbacks.onCollapseChange(this.collapsedIds);
    }

    expandToLevel(level) {
      if (!this.ast?.root) return;
      this.collapsedIds.clear();
      const walk = (node) => {
        if (node.depth >= level && node.children.length > 0) {
          this.collapsedIds.add(node.id);
        }
        for (const c of node.children || []) walk(c);
      };
      walk(this.ast.root);
      this.render();
      this.callbacks.onCollapseChange(this.collapsedIds);
    }

    revealNode(nodeId) {
      if (!this.ast) return;
      const findAncestors = (curr, target, acc) => {
        if (curr.id === target) return acc;
        for (const c of curr.children || []) {
          const res = findAncestors(c, target, [...acc, curr.id]);
          if (res) return res;
        }
        return null;
      };
      const ancestors = findAncestors(this.ast.root, nodeId, []);
      if (ancestors) {
        let changed = false;
        for (const ancId of ancestors) {
          if (this.collapsedIds.delete(ancId)) changed = true;
        }
        if (changed) this.render();
      }
    }

    selectNode(nodeId) {
      this.selectedNodeId = nodeId;
      this._updateSelectionVisuals();
      this.callbacks.onSelectNode(nodeId ? this.ast?.nodeMap[nodeId] || null : null);
    }

    _updateSelectionVisuals() {
      const groups = this.nodesLayer.querySelectorAll('.mm-node-group');
      for (const g of groups) {
        g.classList.toggle('is-selected', g.dataset.id === this.selectedNodeId);
      }
      this._positionActionBar();
    }

    _positionActionBar() {
      if (!this.editable || !this.actionBar) return;
      if (!this.selectedNodeId || this.editingNodeId || !this.layoutData) {
        this.actionBar.classList.add('hidden');
        return;
      }
      const lNode = this.layoutData.nodes.find((n) => n.id === this.selectedNodeId);
      if (!lNode) {
        this.actionBar.classList.add('hidden');
        return;
      }

      const screenX = lNode.x * this.transform.scale + this.transform.x;
      const screenY = (lNode.y - lNode.height / 2) * this.transform.scale + this.transform.y;

      const delBtn = this.actionBar.querySelector('[data-action="delete"]');
      const sibBtn = this.actionBar.querySelector('[data-action="sibling"]');
      const foldBtn = this.actionBar.querySelector('[data-action="fold"]');
      if (delBtn) delBtn.disabled = lNode.depth === 0;
      if (sibBtn) sibBtn.disabled = lNode.depth === 0;
      if (foldBtn) {
        foldBtn.disabled = !lNode.hasChildren;
        foldBtn.textContent = lNode.isCollapsed ? 'Déplier' : 'Replier';
      }

      this.actionBar.classList.remove('hidden');
      const barWidth = this.actionBar.offsetWidth || 260;
      const maxLeft = Math.max(8, this.container.clientWidth - barWidth - 8);
      const left = Math.min(maxLeft, Math.max(8, screenX - barWidth / 2));
      const top = Math.max(8, screenY - 40);
      this.actionBar.style.left = `${left}px`;
      this.actionBar.style.top = `${top}px`;
    }

    startInlineEdit(nodeId) {
      if (!this.editable || !this.ast) return;
      const astNode = this.ast.nodeMap[nodeId];
      if (!astNode) return;
      this.editingNodeId = nodeId;
      this._positionActionBar();

      const group = this.nodesLayer.querySelector(`.mm-node-group[data-id="${nodeId}"]`);
      if (!group) return;
      const card = group.querySelector('.mm-node-card');
      if (!card) return;

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'mm-inline-editor';
      input.value = astNode.rawText;

      card.innerHTML = '';
      card.appendChild(input);
      input.focus();
      input.select();

      let committed = false;
      const finish = (save) => {
        if (committed) return;
        committed = true;
        const val = input.value;
        this.editingNodeId = null;
        if (save && val.trim() !== '' && val !== astNode.rawText) {
          this.callbacks.onNodeEdit(astNode, val);
        } else {
          this.render();
        }
      };

      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      });
      input.addEventListener('blur', () => finish(true));
    }

    render() {
      if (!this.ast || !this.ast.root) return;
      const { layoutMindMap } = globalThis.RechDoc.layout;
      const { highlightHtml } = globalThis.RechDoc.search;

      const maxWidth = this.ast.options?.maxWidth || 280;
      const visibleFilterSet =
        this.searchState.filterMode && this.searchState.tokens.length > 0
          ? this.searchState.visibleFilterIds
          : null;

      this.layoutData = layoutMindMap(this.ast.root, {
        layout: this.layoutMode,
        maxWidth,
        spacingHorizontal: this.ast.options?.spacingHorizontal || 76,
        spacingVertical: this.ast.options?.spacingVertical || 12,
        colorFreezeLevel: this.ast.options?.colorFreezeLevel || 2,
        collapsedIds: this.collapsedIds,
        visibleNodeIds: visibleFilterSet,
        measureFn: (node, mw) => this._measureNode(node, mw),
      });

      // Render curved links
      const linksFrag = document.createDocumentFragment();
      for (const link of this.layoutData.links) {
        const dx = (link.endX - link.startX) * 0.52;
        const d = `M ${link.startX} ${link.startY} C ${link.startX + dx} ${link.startY}, ${link.endX - dx} ${link.endY}, ${link.endX} ${link.endY}`;
        const isDimmed =
          this.searchState.tokens.length > 0 &&
          !this.searchState.filterMode &&
          !this.searchState.visibleFilterIds?.has(link.target.id);

        const pathEl = createSvgEl('path', {
          class: `mm-link ${isDimmed ? 'is-dimmed' : ''}`,
          d,
          stroke: link.color,
          'stroke-width': link.depth === 1 ? 2.5 : 1.75,
          fill: 'none',
        });
        linksFrag.appendChild(pathEl);
      }
      this.linksLayer.innerHTML = '';
      this.linksLayer.appendChild(linksFrag);

      // Render nodes
      const nodesFrag = document.createDocumentFragment();
      const hasQuery = this.searchState.tokens.length > 0;

      for (const lNode of this.layoutData.nodes) {
        const isMatch = hasQuery && this.searchState.matchIds.has(lNode.id);
        const isActiveMatch = hasQuery && this.searchState.activeNodeId === lNode.id;
        const isDimmed = hasQuery && !this.searchState.filterMode && !isMatch && lNode.depth > 0;

        const g = createSvgEl('g', {
          class: [
            'mm-node-group',
            lNode.depth === 0 ? 'is-root' : '',
            this.selectedNodeId === lNode.id ? 'is-selected' : '',
            isMatch ? 'is-match' : '',
            isActiveMatch ? 'is-active-match' : '',
            isDimmed ? 'is-dimmed' : '',
          ]
            .filter(Boolean)
            .join(' '),
          'data-id': lNode.id,
          transform: `translate(${lNode.x}, ${lNode.y})`,
        });

        // ForeignObject card
        const fo = createSvgEl('foreignObject', {
          x: -lNode.width / 2,
          y: -lNode.height / 2,
          width: lNode.width,
          height: lNode.height,
          class: 'mm-node-fo',
        });

        const wrapper = document.createElementNS(XHTML_NS, 'div');
        wrapper.setAttribute('xmlns', XHTML_NS);
        const depthClass = lNode.depth === 0 ? 'is-root' : lNode.depth === 1 ? 'is-depth-1' : 'is-leaf';
        wrapper.className = `mm-node-card ${depthClass}`;
        wrapper.style.setProperty('--branch-color', lNode.color);

        if (lNode.data.checkbox) {
          const cb = document.createElementNS(XHTML_NS, 'button');
          cb.type = 'button';
          cb.className = `mm-checkbox ${lNode.data.checkbox === 'done' ? 'is-done' : ''}`;
          cb.title = lNode.data.checkbox === 'done' ? 'Marquer non fait' : 'Marquer fait';
          cb.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.editable) this.callbacks.onToggleCheckbox(lNode.data);
          });
          wrapper.appendChild(cb);
        }

        const contentDiv = document.createElementNS(XHTML_NS, 'div');
        contentDiv.className = 'mm-node-content';
        contentDiv.innerHTML = hasQuery
          ? highlightHtml(lNode.data.html, this.searchState.tokens)
          : lNode.data.html;
        wrapper.appendChild(contentDiv);

        // Tag click delegation
        wrapper.addEventListener('click', (e) => {
          const tagEl = e.target.closest('.md-tag');
          if (tagEl) {
            e.stopPropagation();
            this.callbacks.onTagClick(tagEl.dataset.tag || tagEl.textContent);
            return;
          }
          if (e.target.closest('a')) {
            e.stopPropagation();
            return;
          }
          this.selectNode(lNode.id);
          this.container.focus({ preventScroll: true });
        });

        wrapper.addEventListener('dblclick', (e) => {
          e.stopPropagation();
          if (e.target.closest('a')) return;
          if (this.editable) {
            this.startInlineEdit(lNode.id);
          } else if (lNode.hasChildren) {
            this.toggleCollapse(lNode.id);
          }
        });

        fo.appendChild(wrapper);
        g.appendChild(fo);

        // Collapse/expand handle on nodes with children
        if (lNode.hasChildren) {
          const dir = lNode.dir || 1;
          const handleX =
            lNode.depth === 0
              ? lNode.width / 2 + 10
              : dir === 1
                ? lNode.width / 2 + 10
                : -lNode.width / 2 - 10;

          const foldGroup = createSvgEl('g', {
            class: `mm-fold-btn ${lNode.isCollapsed ? 'is-collapsed' : ''}`,
            transform: `translate(${handleX}, 0)`,
          });

          const circle = createSvgEl('circle', {
            r: lNode.isCollapsed ? 10 : 7,
            fill: lNode.isCollapsed ? lNode.color : 'var(--bg-surface)',
            stroke: lNode.color,
            'stroke-width': 1.8,
          });
          const label = createSvgEl('text', {
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            class: 'mm-fold-label',
            fill: lNode.isCollapsed ? '#ffffff' : lNode.color,
          });
          label.textContent = lNode.isCollapsed ? `+${lNode.hiddenCount}` : '−';

          foldGroup.appendChild(circle);
          foldGroup.appendChild(label);
          foldGroup.addEventListener('click', (e) => {
            e.stopPropagation();
            this.toggleCollapse(lNode.id);
          });
          g.appendChild(foldGroup);
        }

        nodesFrag.appendChild(g);
      }

      this.nodesLayer.innerHTML = '';
      this.nodesLayer.appendChild(nodesFrag);

      this._applyTransform();
      this._positionActionBar();
    }

    _applyTransform() {
      this.stage.setAttribute(
        'transform',
        `translate(${this.transform.x}, ${this.transform.y}) scale(${this.transform.scale})`
      );
      this._positionActionBar();
      this.callbacks.onViewChange({ ...this.transform });
    }

    zoomBy(factor) {
      const w = this.container.clientWidth || 800;
      const h = this.container.clientHeight || 600;
      const cx = w / 2;
      const cy = h / 2;
      const nextScale = Math.min(3.5, Math.max(0.18, this.transform.scale * factor));
      const ratio = nextScale / this.transform.scale;
      this.transform.x = cx - (cx - this.transform.x) * ratio;
      this.transform.y = cy - (cy - this.transform.y) * ratio;
      this.transform.scale = nextScale;
      this._applyTransform();
    }

    animateTransform(targetX, targetY, targetScale, duration = 260) {
      if (this.animFrame) cancelAnimationFrame(this.animFrame);
      const startX = this.transform.x;
      const startY = this.transform.y;
      const startS = this.transform.scale;
      const t0 = performance.now();

      const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
      const step = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const e = easeOutCubic(p);
        this.transform.x = startX + (targetX - startX) * e;
        this.transform.y = startY + (targetY - startY) * e;
        this.transform.scale = startS + (targetScale - startS) * e;
        this._applyTransform();
        if (p < 1) {
          this.animFrame = requestAnimationFrame(step);
        } else {
          this.animFrame = null;
        }
      };
      this.animFrame = requestAnimationFrame(step);
    }

    fitToView(padding = 48, animate = true) {
      if (!this.layoutData || !this.layoutData.nodes.length) return;
      const w = this.container.clientWidth || 800;
      const h = this.container.clientHeight || 600;
      const b = this.layoutData.bounds;
      const mapW = Math.max(100, b.width + 40);
      const mapH = Math.max(80, b.height + 40);

      const scaleX = (w - padding * 2) / mapW;
      const scaleY = (h - padding * 2) / mapH;
      const targetScale = Math.min(1.25, Math.max(0.22, Math.min(scaleX, scaleY)));

      const centerX = (b.minX + b.maxX) / 2;
      const centerY = (b.minY + b.maxY) / 2;
      const targetX = w / 2 - centerX * targetScale;
      const targetY = h / 2 - centerY * targetScale;

      if (animate) {
        this.animateTransform(targetX, targetY, targetScale);
      } else {
        this.transform = { x: targetX, y: targetY, scale: targetScale };
        this._applyTransform();
      }
    }

    focusNode(nodeId, minScale = 0.95) {
      this.revealNode(nodeId);
      if (!this.layoutData) return;
      const lNode = this.layoutData.nodes.find((n) => n.id === nodeId);
      if (!lNode) return;
      const w = this.container.clientWidth || 800;
      const h = this.container.clientHeight || 600;
      const targetScale = Math.max(this.transform.scale, minScale);
      const targetX = w / 2 - lNode.x * targetScale;
      const targetY = h / 2 - lNode.y * targetScale;
      this.selectNode(nodeId);
      this.animateTransform(targetX, targetY, targetScale);
    }

    exportSvgString(theme = 'light') {
      if (!this.layoutData) return '';
      const b = this.layoutData.bounds;
      const pad = 40;
      const vbX = Math.floor(b.minX - pad);
      const vbY = Math.floor(b.minY - pad);
      const vbW = Math.ceil(b.width + pad * 2);
      const vbH = Math.ceil(b.height + pad * 2);

      const bg = theme === 'dark' ? '#0f172a' : '#ffffff';
      const fg = theme === 'dark' ? '#f1f5f9' : '#0f172a';
      const cardBg = theme === 'dark' ? '#1e293b' : '#ffffff';
      const border = theme === 'dark' ? '#334155' : '#cbd5e1';

      const cloneStage = this.stage.cloneNode(true);
      cloneStage.removeAttribute('transform');

      const styleBlock = `
        svg { background: ${bg}; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        .mm-node-card { display: flex; align-items: flex-start; gap: 6px; padding: 5px 10px; border-radius: 8px; background: ${cardBg}; color: ${fg}; border: 1.5px solid var(--branch-color, ${border}); font-size: 13px; line-height: 1.38; box-sizing: border-box; width: 100%; height: 100%; }
        .mm-node-card.is-root { background: #2563eb; color: #ffffff; border-color: #1d4ed8; font-weight: 700; font-size: 15px; justify-content: center; }
        .mm-node-card.is-depth-1 { font-weight: 600; font-size: 14px; }
        .mm-node-content { word-break: break-word; }
        .mm-node-content a { color: #3b82f6; text-decoration: underline; }
        .mm-node-content code { background: rgba(148,163,184,0.2); padding: 1px 4px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 0.9em; }
        .mm-fold-label { font-size: 11px; font-weight: 700; font-family: sans-serif; }
      `;

      const serializer = new XMLSerializer();
      const stageMarkup = serializer.serializeToString(cloneStage);
      return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="${SVG_NS}" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}"><style>${styleBlock}</style>${stageMarkup}</svg>`;
    }
  }

  return {
    MindMapRenderer,
  };
});
