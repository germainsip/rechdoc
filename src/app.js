(function () {
  const {
    parser,
    serializer,
    viewerUi,
    viewerStyles,
    exporter,
  } = window.RechDoc;

  viewerStyles.injectViewerStyles(document);

  const STORAGE_KEY = 'rechdoc.documents.v1';
  const ACTIVE_ID_KEY = 'rechdoc.activeDocId.v1';
  const THEME_KEY = 'rechdoc.theme.v1';

  const TEMPLATES = {
    demo: `---
title: Documentation Produit & Recherche
markmap:
  colorFreezeLevel: 2
  maxWidth: 280
---

# Plateforme RechDoc #v1

## Fonctionnalités Clés #core
- Édition en temps réel
  - Syntaxe **Markmap** complète (\`#\`, \`-\`, \`*\`, \`1.\`)
  - Édition directe sur la carte *(double-clic ou \`F2\`)*
  - Cases à cocher interactives
    - [x] Export HTML autonome
    - [x] Moteur de recherche sans serveur
    - [ ] Synchronisation cloud optionnelle
- Moteur de recherche intégré #recherche
  - Insensible aux accents (\`etat\` trouve \`État\`)
  - Recherche dans les branches repliées
  - Mode **Filtrer** pour isoler les résultats
  - Navigation clavier (\`Entrée\` / \`Shift+Entrée\`)
- Visualisation dynamique
  - Disposition **Arbre** ou **Bilatérale**
  - Zoom fluide et centrage automatique
  - Thème clair & sombre

## Architecture Technique #tech <!-- markmap: fold -->
### Parseur & AST
- Frontmatter YAML (\`title\`, \`markmap\`)
- Hiérarchie titres + listes imbriquées
- Suivi exact des numéros de lignes
- Directive \`<!-- markmap: fold -->\`
### Rendu SVG
- Courbes de Bézier adaptatives
- Mesure précise des nœuds multi-lignes
- Blocs de code intégrés
  \`\`\`js
  const results = searchMindMap(ast.root, "recherche");
  \`\`\`
### Export Autonome
- Fichier \`.html\` unique 100% hors-ligne
- Source Markdown embarquée pour ré-édition
- Export \`.md\` et \`.svg\` inclus

## Raccourcis Utiles #productivité
- Dans l'éditeur
  - \`Tab\` / \`Shift+Tab\` pour indenter
  - \`Ctrl/Cmd + Z\` pour annuler
- Sur la carte
  - \`F2\` ou \`Double-clic\` pour renommer
  - \`Tab\` pour ajouter un enfant
  - \`Entrée\` pour ajouter un frère
  - \`Espace\` pour replier/déplier
  - \`/\` ou \`Ctrl/Cmd + F\` pour rechercher`,

    projet: `# Lancement Projet #roadmap

## Phase 1 : Découverte #recherche
- Interviews utilisateurs
- Analyse concurrentielle
- Définition du cahier des charges
  - [x] Périmètre fonctionnel
  - [ ] Validation budget

## Phase 2 : Conception #design
- Maquettes UX/UI
- Architecture technique
  - Base de données PostgreSQL
  - API REST / GraphQL
- Prototypage rapide

## Phase 3 : Développement #dev
- Sprint 1 : Authentification & Profils
- Sprint 2 : Moteur principal
- Sprint 3 : Tests & Performances <!-- markmap: fold -->
  - Tests unitaires
  - Tests de charge
  - Audit sécurité

## Phase 4 : Déploiement #ops
- Mise en production progressive
- Documentation utilisateur
- Suivi des métriques clés`,

    architecture: `---
title: Architecture Logicielle
markmap:
  layout: bilateral
  colorFreezeLevel: 2
---

# Système Distribué

## Frontend Web #ui
- Application SPA réactive
- Cache local IndexedDB
- Accessibilité WCAG AA

## Passerelle API #gateway
- Authentification JWT / OAuth2
- Limitation de débit *(rate limiting)*
- Routage & agrégation

## Services Métier #backend
- Service Utilisateurs
- Service Indexation & Recherche #search
  - Tokenisation multilingue
  - Tolérance aux fautes
- Service Notifications

## Données & Observabilité #infra
- PostgreSQL (données relationnelles)
- Redis (cache & files)
- Logs structurés & métriques Prometheus`,
  };

  // DOM Elements
  const studioShell = document.getElementById('studio-shell');
  const workspace = document.getElementById('studio-workspace');
  const docSelect = document.getElementById('doc-select');
  const btnNewDoc = document.getElementById('btn-new-doc');
  const btnDeleteDoc = document.getElementById('btn-delete-doc');
  const templateSelect = document.getElementById('template-select');
  const btnImport = document.getElementById('btn-import');
  const fileInput = document.getElementById('file-input');
  const btnSave = document.getElementById('btn-save');
  const btnSaveAs = document.getElementById('btn-save-as');
  const btnExportAll = document.getElementById('btn-export-all');
  const btnExportHtml = document.getElementById('btn-export-html');
  const btnExportSvg = document.getElementById('btn-export-svg');
  const saveStatusEl = document.getElementById('save-status');
  const autosaveStatusEl = document.getElementById('autosave-status');
  const btnHelp = document.getElementById('btn-help');
  const modeBtns = document.querySelectorAll('[data-view-mode]');
  const editorPane = document.getElementById('editor-pane');
  const editor = document.getElementById('markdown-editor');
  const editorStats = document.getElementById('editor-stats');
  const btnUndo = document.getElementById('btn-undo');
  const btnRedo = document.getElementById('btn-redo');
  const btnIndent = document.getElementById('btn-indent');
  const btnOutdent = document.getElementById('btn-outdent');
  const resizer = document.getElementById('studio-resizer');
  const viewerMount = document.getElementById('viewer-mount');
  const helpModal = document.getElementById('help-modal');
  const closeHelpBtn = document.getElementById('close-help');
  const toastEl = document.getElementById('studio-toast');
  const dropOverlay = document.getElementById('drop-overlay');

  let docs = loadDocuments();
  let activeDocId = loadActiveDocId(docs);
  let theme = loadTheme();
  studioShell.setAttribute('data-theme', theme);

  // Undo / Redo stacks & file handles per document
  const historyMap = new Map();
  const fileHandleMap = new Map();
  let debounceTimer = null;
  let toastTimer = null;

  function formatTimeHHMM(ts) {
    const d = new Date(ts || Date.now());
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  }

  function loadDocuments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((d) => ({
            ...d,
            lastSavedContent: typeof d.lastSavedContent === 'string' ? d.lastSavedContent : d.content,
          }));
        }
      }
    } catch (_) {}
    return [
      {
        id: 'doc_demo',
        title: 'Documentation Produit & Recherche',
        content: TEMPLATES.demo,
        lastSavedContent: TEMPLATES.demo,
        updatedAt: Date.now(),
      },
    ];
  }

  function isDocDirty(doc) {
    return doc.content !== doc.lastSavedContent;
  }

  function updateSaveStatusUI() {
    const doc = getActiveDoc();
    if (!doc || !saveStatusEl) return;
    const dirty = isDocDirty(doc);
    const hasFile = fileHandleMap.has(doc.id);
    const labelName = doc.fileName || '';

    btnSave.classList.toggle('is-dirty', dirty);
    saveStatusEl.classList.toggle('is-dirty', dirty);
    saveStatusEl.classList.toggle('is-saved', !dirty);

    if (dirty) {
      saveStatusEl.textContent = labelName ? `● Modifié · ${labelName}` : '● Non enregistré';
      saveStatusEl.title = 'Modifications non encore enregistrées dans un fichier (.md)';
      document.title = `● ${doc.title} — RechDoc`;
    } else {
      const savedAt = doc.savedAt ? ` (${formatTimeHHMM(doc.savedAt)})` : '';
      saveStatusEl.textContent = labelName
        ? `✓ Enregistré · ${labelName}${savedAt}`
        : `✓ Enregistré${savedAt}`;
      saveStatusEl.title = hasFile
        ? `Synchronisé avec le fichier local ${labelName}`
        : 'Aucune modification en attente';
      document.title = `${doc.title} — RechDoc`;
    }

    if (autosaveStatusEl) {
      autosaveStatusEl.textContent = `Brouillon navigateur enregistré à ${formatTimeHHMM(doc.updatedAt)} · Glisser-déposer .md/.html/.json`;
    }
  }

  function saveDocuments() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(docs));
      localStorage.setItem(ACTIVE_ID_KEY, activeDocId);
    } catch (_) {}
  }

  function loadActiveDocId(list) {
    try {
      const saved = localStorage.getItem(ACTIVE_ID_KEY);
      if (saved && list.some((d) => d.id === saved)) return saved;
    } catch (_) {}
    return list[0].id;
  }

  function loadTheme() {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {}
    return 'light';
  }

  function getActiveDoc() {
    return docs.find((d) => d.id === activeDocId) || docs[0];
  }

  function getHistory(docId) {
    if (!historyMap.has(docId)) {
      const doc = docs.find((d) => d.id === docId);
      historyMap.set(docId, {
        stack: [doc ? doc.content : ''],
        index: 0,
      });
    }
    return historyMap.get(docId);
  }

  function pushHistory(docId, content) {
    const h = getHistory(docId);
    if (h.stack[h.index] === content) return;
    h.stack = h.stack.slice(0, h.index + 1);
    h.stack.push(content);
    if (h.stack.length > 100) {
      h.stack.shift();
    } else {
      h.index++;
    }
    updateUndoRedoButtons();
  }

  function updateUndoRedoButtons() {
    const h = getHistory(activeDocId);
    btnUndo.disabled = h.index <= 0;
    btnRedo.disabled = h.index >= h.stack.length - 1;
  }

  function deriveTitle(markdown) {
    const ast = parser.parseMarkdown(markdown);
    return ast.frontmatter?.title || ast.root?.plainText || 'Sans titre';
  }

  function renderDocSelect() {
    docSelect.innerHTML = '';
    for (const doc of docs) {
      const opt = document.createElement('option');
      opt.value = doc.id;
      const dirtyPrefix = isDocDirty(doc) ? '● ' : '';
      const fileSuffix = doc.fileName ? ` (${doc.fileName})` : '';
      opt.textContent = `${dirtyPrefix}${doc.title}${fileSuffix}`;
      if (doc.id === activeDocId) opt.selected = true;
      docSelect.appendChild(opt);
    }
    btnDeleteDoc.disabled = docs.length <= 1;
  }

  function updateEditorStats(markdown) {
    const lines = markdown.split('\n').length;
    const chars = markdown.length;
    editorStats.textContent = `${lines} lignes · ${chars} caractères`;
  }

  // Mount interactive editable viewer
  const viewer = viewerUi.mountViewer(viewerMount, {
    markdown: getActiveDoc().content,
    editable: true,
    theme,
    captureFindShortcut: false,
    autoOpenResultsDrawer: false,
    onThemeChange: (nextTheme) => {
      theme = nextTheme;
      studioShell.setAttribute('data-theme', theme);
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch (_) {}
    },
    onNodeEdit: (node, newText) => {
      const nextMd = serializer.updateNodeText(editor.value, node, newText);
      applyExternalMarkdownChange(nextMd);
    },
    onToggleCheckbox: (node) => {
      const nextMd = serializer.toggleTaskCheckbox(editor.value, node);
      applyExternalMarkdownChange(nextMd);
    },
    onAddChild: (parentNode) => {
      const placeholder = 'Nouvelle idée';
      const nextMd = serializer.addChildNode(editor.value, parentNode, placeholder);
      applyExternalMarkdownChange(nextMd, () => {
        // Find newly added node near expected line & start inline edit
        const ast = viewer.getAst();
        if (!ast) return;
        const updatedParent = ast.nodeMap[parentNode.id] || ast.root;
        const lastChild = updatedParent?.children?.[updatedParent.children.length - 1];
        if (lastChild) {
          viewer.renderer.revealNode(lastChild.id);
          viewer.renderer.selectNode(lastChild.id);
          viewer.renderer.startInlineEdit(lastChild.id);
        }
      });
    },
    onAddSibling: (targetNode) => {
      const placeholder = 'Nouvelle idée';
      const astBefore = viewer.getAst();
      const parentBefore = serializer.findParentNode(astBefore?.root, targetNode.id);
      const nextMd = serializer.addSiblingNode(editor.value, targetNode, astBefore?.root, placeholder);
      applyExternalMarkdownChange(nextMd, () => {
        const ast = viewer.getAst();
        if (!ast) return;
        const parentAfter = parentBefore ? ast.nodeMap[parentBefore.id] : ast.root;
        if (!parentAfter) return;
        const targetIdx = parentAfter.children.findIndex((c) => c.id === targetNode.id);
        const created =
          targetIdx !== -1 && parentAfter.children[targetIdx + 1]
            ? parentAfter.children[targetIdx + 1]
            : parentAfter.children[parentAfter.children.length - 1];
        if (created) {
          viewer.renderer.selectNode(created.id);
          viewer.renderer.startInlineEdit(created.id);
        }
      });
    },
    onDeleteNode: (targetNode) => {
      const nextMd = serializer.deleteNode(editor.value, targetNode);
      applyExternalMarkdownChange(nextMd);
      viewer.renderer.selectNode(null);
      showToast('Nœud supprimé (Ctrl+Z pour annuler)');
    },
    onSelectNode: (node) => {
      if (!node || node.lineStart < 0) return;
      highlightEditorLine(node.lineStart);
    },
  });

  function highlightEditorLine(lineIndex) {
    const lines = editor.value.split('\n');
    if (lineIndex < 0 || lineIndex >= lines.length) return;
    let offset = 0;
    for (let i = 0; i < lineIndex; i++) {
      offset += lines[i].length + 1;
    }
    const lineHeight = 20.8;
    const targetScroll = Math.max(0, lineIndex * lineHeight - editor.clientHeight / 3);
    editor.scrollTop = targetScroll;
    // Keep selection range updated without stealing focus from canvas
    editor.setSelectionRange(offset, offset + lines[lineIndex].length);
  }

  function applyExternalMarkdownChange(nextMd, afterRenderCb) {
    if (nextMd === editor.value) return;
    editor.value = nextMd;
    syncDocumentContent(nextMd, { immediate: true, pushToHistory: true });
    if (afterRenderCb) {
      requestAnimationFrame(afterRenderCb);
    }
  }

  function syncDocumentContent(content, { immediate = false, pushToHistory = true, fit = false } = {}) {
    const doc = getActiveDoc();
    doc.content = content;
    doc.title = deriveTitle(content);
    doc.updatedAt = Date.now();
    saveDocuments();
    renderDocSelect();
    updateEditorStats(content);
    updateSaveStatusUI();

    if (pushToHistory) {
      pushHistory(doc.id, content);
    }

    const runUpdate = () => {
      viewer.setMarkdown(content, { fit });
    };

    clearTimeout(debounceTimer);
    if (immediate) {
      runUpdate();
    } else {
      debounceTimer = setTimeout(runUpdate, 140);
    }
  }

  function switchDocument(docId, { fit = true } = {}) {
    activeDocId = docId;
    saveDocuments();
    const doc = getActiveDoc();
    editor.value = doc.content;
    updateEditorStats(doc.content);
    renderDocSelect();
    getHistory(doc.id);
    updateUndoRedoButtons();
    updateSaveStatusUI();
    viewer.setMarkdown(doc.content, { fit, resetFold: true });
  }

  // Initialize editor with active document
  editor.value = getActiveDoc().content;
  updateEditorStats(editor.value);
  renderDocSelect();
  getHistory(activeDocId);
  updateUndoRedoButtons();
  updateSaveStatusUI();

  // Editor input & smart keyboard helpers
  editor.addEventListener('input', () => {
    syncDocumentContent(editor.value, { immediate: false, pushToHistory: true });
  });

  function indentSelection(outdent) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const val = editor.value;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = val.indexOf('\n', end);
    const blockEnd = lineEndIdx === -1 ? val.length : lineEndIdx;
    const selectedBlock = val.slice(lineStart, blockEnd);
    const lines = selectedBlock.split('\n');

    let deltaStart = 0;
    let deltaEnd = 0;

    const updatedLines = lines.map((line, idx) => {
      if (outdent) {
        if (line.startsWith('  ')) {
          if (idx === 0) deltaStart -= 2;
          deltaEnd -= 2;
          return line.slice(2);
        }
        if (line.startsWith('\t') || line.startsWith(' ')) {
          if (idx === 0) deltaStart -= 1;
          deltaEnd -= 1;
          return line.slice(1);
        }
        return line;
      } else {
        if (idx === 0) deltaStart += 2;
        deltaEnd += 2;
        return '  ' + line;
      }
    });

    const replacement = updatedLines.join('\n');
    editor.value = val.slice(0, lineStart) + replacement + val.slice(blockEnd);
    editor.selectionStart = Math.max(lineStart, start + deltaStart);
    editor.selectionEnd = Math.max(editor.selectionStart, end + deltaEnd);
    syncDocumentContent(editor.value, { immediate: false, pushToHistory: true });
  }

  editor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrentDocument({ saveAs: e.shiftKey });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      viewer.focusSearch();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      indentSelection(e.shiftKey);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const pos = editor.selectionStart;
      if (pos !== editor.selectionEnd) return;
      const val = editor.value;
      const lineStart = val.lastIndexOf('\n', pos - 1) + 1;
      const currentLine = val.slice(lineStart, pos);
      const m = currentLine.match(/^(\s*)([-*+]|\d+\.)(\s+\[(?: |x|X)\])?\s+(.*)$/);
      if (m) {
        e.preventDefault();
        const indent = m[1];
        const marker = /^\d+\./.test(m[2]) ? `${parseInt(m[2], 10) + 1}.` : m[2];
        const cb = m[3] ? ' [ ]' : '';
        const textAfter = m[4];

        if (!textAfter.trim()) {
          // Empty bullet: exit list item cleanly
          editor.value = val.slice(0, lineStart) + indent + val.slice(pos);
          editor.selectionStart = editor.selectionEnd = lineStart + indent.length;
        } else {
          const insertion = `\n${indent}${marker}${cb} `;
          editor.value = val.slice(0, pos) + insertion + val.slice(pos);
          editor.selectionStart = editor.selectionEnd = pos + insertion.length;
        }
        syncDocumentContent(editor.value, { immediate: false, pushToHistory: true });
      }
    }
  });

  function undo() {
    const h = getHistory(activeDocId);
    if (h.index <= 0) return;
    h.index--;
    const content = h.stack[h.index];
    editor.value = content;
    syncDocumentContent(content, { immediate: true, pushToHistory: false });
    updateUndoRedoButtons();
  }

  function redo() {
    const h = getHistory(activeDocId);
    if (h.index >= h.stack.length - 1) return;
    h.index++;
    const content = h.stack[h.index];
    editor.value = content;
    syncDocumentContent(content, { immediate: true, pushToHistory: false });
    updateUndoRedoButtons();
  }

  btnUndo.addEventListener('click', undo);
  btnRedo.addEventListener('click', redo);
  btnIndent.addEventListener('click', () => {
    editor.focus();
    indentSelection(false);
  });
  btnOutdent.addEventListener('click', () => {
    editor.focus();
    indentSelection(true);
  });

  // Document selector & management
  docSelect.addEventListener('change', () => {
    switchDocument(docSelect.value, { fit: true });
  });

  btnNewDoc.addEventListener('click', () => {
    const id = `doc_${Date.now()}`;
    const initial = `# Nouvelle carte mentale\n\n## Branche 1\n- Idée A\n- Idée B\n\n## Branche 2\n- Idée C\n`;
    const newDoc = {
      id,
      title: 'Nouvelle carte mentale',
      content: initial,
      lastSavedContent: '',
      updatedAt: Date.now(),
    };
    docs.unshift(newDoc);
    switchDocument(id, { fit: true });
    editor.focus();
    showToast('Nouvelle carte créée');
  });

  btnDeleteDoc.addEventListener('click', () => {
    if (docs.length <= 1) return;
    const doc = getActiveDoc();
    if (!window.confirm(`Supprimer la carte « ${doc.title} » ?`)) return;
    docs = docs.filter((d) => d.id !== doc.id);
    historyMap.delete(doc.id);
    fileHandleMap.delete(doc.id);
    switchDocument(docs[0].id, { fit: true });
    showToast('Carte supprimée');
  });

  templateSelect.addEventListener('change', () => {
    const key = templateSelect.value;
    if (!key || !TEMPLATES[key]) return;
    templateSelect.value = '';
    const id = `doc_${Date.now()}`;
    const content = TEMPLATES[key];
    docs.unshift({
      id,
      title: deriveTitle(content),
      content,
      lastSavedContent: content,
      updatedAt: Date.now(),
    });
    switchDocument(id, { fit: true });
    showToast('Modèle chargé');
  });

  // View mode switch (split / map / editor)
  for (const btn of modeBtns) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.viewMode;
      workspace.setAttribute('data-mode', mode);
      for (const b of modeBtns) b.classList.toggle('is-active', b === btn);
      if (mode !== 'editor') {
        requestAnimationFrame(() => viewer.renderer.fitToView(48, false));
      }
    });
  }

  // Resizable split pane
  let resizing = false;
  resizer.addEventListener('pointerdown', (e) => {
    resizing = true;
    resizer.classList.add('is-dragging');
    e.preventDefault();
  });
  window.addEventListener('pointermove', (e) => {
    if (!resizing) return;
    const rect = workspace.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.min(72, Math.max(20, pct));
    editorPane.style.width = `${clamped}%`;
  });
  window.addEventListener('pointerup', () => {
    if (!resizing) return;
    resizing = false;
    resizer.classList.remove('is-dragging');
  });

  // Import / Open (.md, exported standalone .html, or .json workspace backup)
  function handleImportedText(filename, text, fileHandle = null) {
    if (/\.json$/i.test(filename)) {
      try {
        const payload = JSON.parse(text);
        if (!payload || !Array.isArray(payload.documents) || payload.documents.length === 0) {
          showToast('Fichier JSON non reconnu comme sauvegarde RechDoc.');
          return;
        }
        const restored = payload.documents
          .filter((d) => d && typeof d.content === 'string')
          .map((d, idx) => ({
            id: `doc_${Date.now()}_${idx}`,
            title: deriveTitle(d.content),
            content: d.content,
            lastSavedContent: d.content,
            fileName: d.fileName || undefined,
            updatedAt: d.updatedAt || Date.now(),
          }));
        if (!restored.length) {
          showToast('Aucune carte valide dans cette sauvegarde.');
          return;
        }
        docs = [...restored, ...docs];
        switchDocument(restored[0].id, { fit: true });
        showToast(`${restored.length} carte(s) restaurée(s) depuis ${filename}`);
        return;
      } catch (_) {
        showToast('Erreur de lecture du fichier JSON.');
        return;
      }
    }

    let mdContent = text;
    if (/\.html?$/i.test(filename)) {
      const tmp = document.createElement('div');
      tmp.innerHTML = text;
      const sourceScript = tmp.querySelector('#rechdoc-source');
      if (!sourceScript) {
        showToast('Ce fichier HTML ne contient pas de source Markmap RechDoc.');
        return;
      }
      mdContent = sourceScript.textContent || '';
    }

    const id = `doc_${Date.now()}`;
    const isMarkdownFile = /\.(md|markdown|txt)$/i.test(filename);
    docs.unshift({
      id,
      title: deriveTitle(mdContent),
      content: mdContent,
      lastSavedContent: mdContent,
      fileName: isMarkdownFile ? filename : undefined,
      savedAt: isMarkdownFile ? Date.now() : undefined,
      updatedAt: Date.now(),
    });
    if (fileHandle && isMarkdownFile) {
      fileHandleMap.set(id, fileHandle);
    }
    switchDocument(id, { fit: true });
    showToast(`Ouvert : ${filename}`);
  }

  function handleImportedFile(file, fileHandle = null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleImportedText(file.name, String(reader.result || ''), fileHandle);
    };
    reader.readAsText(file, 'utf-8');
  }

  async function openFileWithPicker() {
    if (typeof window.showOpenFilePicker === 'function') {
      try {
        const [handle] = await window.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'Cartes mentales RechDoc / Markmap',
              accept: {
                'text/markdown': ['.md', '.markdown', '.txt'],
                'text/html': ['.html', '.htm'],
                'application/json': ['.json'],
              },
            },
          ],
        });
        if (!handle) return;
        const file = await handle.getFile();
        handleImportedFile(file, handle);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fallback to classic file input if File System Access API is blocked (e.g. file://)
      }
    }
    fileInput.click();
  }

  btnImport.addEventListener('click', openFileWithPicker);
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) handleImportedFile(file);
    fileInput.value = '';
  });

  // Drag & drop support
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      dragDepth++;
      dropOverlay.classList.remove('hidden');
    }
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.add('hidden');
  });
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
  });
  window.addEventListener('drop', (e) => {
    dragDepth = 0;
    dropOverlay.classList.add('hidden');
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      e.preventDefault();
      handleImportedFile(file);
    }
  });

  // Download helper & exports
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getSlug() {
    const title = getActiveDoc().title || 'carte-mentale';
    return (
      title
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'carte-mentale'
    );
  }

  async function writeToFileHandle(handle, content) {
    if (typeof handle.queryPermission === 'function') {
      const perm = await handle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && typeof handle.requestPermission === 'function') {
        const req = await handle.requestPermission({ mode: 'readwrite' });
        if (req !== 'granted') {
          throw new Error('Permission refusée pour écrire le fichier.');
        }
      }
    }
    const writable = await handle.createWritable();
    await writable.write(content);
    await writable.close();
  }

  async function saveCurrentDocument({ saveAs = false } = {}) {
    const doc = getActiveDoc();
    const content = editor.value;
    const existingHandle = fileHandleMap.get(doc.id);

    if (!saveAs && existingHandle) {
      try {
        await writeToFileHandle(existingHandle, content);
        doc.lastSavedContent = content;
        doc.fileName = existingHandle.name;
        doc.savedAt = Date.now();
        saveDocuments();
        renderDocSelect();
        updateSaveStatusUI();
        showToast(`Sauvegardé dans ${existingHandle.name}`);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fall through to Save As / download fallback if handle is no longer writable
      }
    }

    if (typeof window.showSaveFilePicker === 'function') {
      try {
        const suggestedName = doc.fileName || `${getSlug()}.md`;
        const handle = await window.showSaveFilePicker({
          suggestedName,
          types: [
            {
              description: 'Markdown Markmap (.md)',
              accept: { 'text/markdown': ['.md', '.markdown'] },
            },
          ],
        });
        await writeToFileHandle(handle, content);
        fileHandleMap.set(doc.id, handle);
        doc.fileName = handle.name;
        doc.lastSavedContent = content;
        doc.savedAt = Date.now();
        saveDocuments();
        renderDocSelect();
        updateSaveStatusUI();
        showToast(`Sauvegardé dans ${handle.name}`);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fallback to direct download if showSaveFilePicker is restricted (e.g. file://)
      }
    }

    const filename = doc.fileName || `${getSlug()}.md`;
    downloadFile(filename, content, 'text/markdown;charset=utf-8');
    doc.fileName = filename;
    doc.lastSavedContent = content;
    doc.savedAt = Date.now();
    saveDocuments();
    renderDocSelect();
    updateSaveStatusUI();
    showToast(`Sauvegardé (téléchargé) : ${filename}`);
  }

  btnSave.addEventListener('click', () => saveCurrentDocument({ saveAs: false }));
  btnSaveAs.addEventListener('click', () => saveCurrentDocument({ saveAs: true }));

  btnExportAll.addEventListener('click', () => {
    const today = new Date().toISOString().slice(0, 10);
    const backup = {
      rechdocWorkspace: true,
      exportedAt: new Date().toISOString(),
      documents: docs.map((d) => ({
        title: d.title,
        content: d.content,
        fileName: d.fileName || null,
        updatedAt: d.updatedAt,
      })),
    };
    const filename = `rechdoc-sauvegarde-${today}.json`;
    downloadFile(filename, JSON.stringify(backup, null, 2), 'application/json;charset=utf-8');
    showToast(`Sauvegarde complète exportée (${docs.length} carte(s))`);
  });

  btnExportHtml.addEventListener('click', () => {
    const html = exporter.generateStandaloneHtml(editor.value, {
      theme,
      layoutMode: viewer.renderer.layoutMode,
      title: getActiveDoc().title,
    });
    const filename = `${getSlug()}.html`;
    downloadFile(filename, html, 'text/html;charset=utf-8');
    showToast(`HTML autonome exporté : ${filename}`);
  });

  btnExportSvg.addEventListener('click', () => {
    const svg = viewer.renderer.exportSvgString(theme);
    const filename = `${getSlug()}.svg`;
    downloadFile(filename, svg, 'image/svg+xml;charset=utf-8');
    showToast(`SVG exporté : ${filename}`);
  });

  window.addEventListener('beforeunload', (e) => {
    const doc = getActiveDoc();
    if (doc && fileHandleMap.has(doc.id) && isDocDirty(doc)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // Help modal
  btnHelp.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  helpModal.addEventListener('click', (e) => {
    if (e.target === helpModal) helpModal.classList.add('hidden');
  });

  // Global shortcuts: Ctrl/Cmd+S, Ctrl/Cmd+F, `/`
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrentDocument({ saveAs: e.shiftKey });
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      viewer.focusSearch();
    } else if (
      e.key === '/' &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      viewer.focusSearch();
    } else if (e.key === 'Escape' && !helpModal.classList.contains('hidden')) {
      helpModal.classList.add('hidden');
    }
  });
})();
