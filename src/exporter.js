(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.exporter = factory;
  const api = factory();
  root.RechDoc.exporter = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createExporterModule() {
  function escapeScriptClosing(str) {
    return String(str || '').replace(/<\/script/gi, '<\\/script');
  }

  function escapeHtmlText(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function generateStandaloneHtml(markdown, options = {}) {
    const factories = globalThis.RechDoc?._factories || {};
    const required = ['parser', 'layout', 'search', 'renderer', 'viewerStyles', 'viewerUi'];
    for (const name of required) {
      if (typeof factories[name] !== 'function') {
        throw new Error(`Module RechDoc._factories.${name} manquant pour l'export autonome.`);
      }
    }

    const parsed = globalThis.RechDoc.parser.parseMarkdown(markdown);
    const title = options.title || parsed.frontmatter?.title || parsed.root?.plainText || 'Carte mentale';
    const theme = options.theme === 'dark' ? 'dark' : 'light';
    const layoutMode =
      options.layoutMode === 'bilateral' || parsed.options?.layout === 'bilateral'
        ? 'bilateral'
        : 'tree';

    const safeMarkdown = escapeScriptClosing(markdown);
    const safeTitle = escapeHtmlText(title);
    const safeFilenameBase = String(title)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'carte-mentale';

    const runtimeBundle = `
window.RechDoc = window.RechDoc || {};
window.RechDoc._factories = window.RechDoc._factories || {};
window.RechDoc.parser = (${factories.parser.toString()})();
window.RechDoc.layout = (${factories.layout.toString()})();
window.RechDoc.search = (${factories.search.toString()})();
window.RechDoc.renderer = (${factories.renderer.toString()})();
window.RechDoc.viewerStyles = (${factories.viewerStyles.toString()})();
window.RechDoc.viewerUi = (${factories.viewerUi.toString()})();
`;

    const bootScript = `
(function () {
  var sourceEl = document.getElementById('rechdoc-source');
  var rawMarkdown = sourceEl ? sourceEl.textContent : '';
  var appRoot = document.getElementById('app');
  var viewer = window.RechDoc.viewerUi.mountViewer(appRoot, {
    markdown: rawMarkdown,
    editable: false,
    theme: ${JSON.stringify(theme)},
    layoutMode: ${JSON.stringify(layoutMode)},
    captureFindShortcut: true,
    autoOpenResultsDrawer: false
  });

  function downloadText(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  var btnMd = document.createElement('button');
  btnMd.type = 'button';
  btnMd.className = 'rd-btn';
  btnMd.title = 'Télécharger la source Markmap (.md)';
  btnMd.textContent = '.md';
  btnMd.addEventListener('click', function () {
    downloadText(${JSON.stringify(safeFilenameBase + '.md')}, rawMarkdown, 'text/markdown;charset=utf-8');
  });

  var btnSvg = document.createElement('button');
  btnSvg.type = 'button';
  btnSvg.className = 'rd-btn';
  btnSvg.title = 'Télécharger en image vectorielle (.svg)';
  btnSvg.textContent = '.svg';
  btnSvg.addEventListener('click', function () {
    var svg = viewer.renderer.exportSvgString(viewer.getTheme());
    downloadText(${JSON.stringify(safeFilenameBase + '.svg')}, svg, 'image/svg+xml;charset=utf-8');
  });

  var btnPrint = document.createElement('button');
  btnPrint.type = 'button';
  btnPrint.className = 'rd-btn';
  btnPrint.title = 'Imprimer ou enregistrer en PDF';
  btnPrint.textContent = 'Imprimer';
  btnPrint.addEventListener('click', function () {
    window.print();
  });

  viewer.extraSlot.appendChild(btnMd);
  viewer.extraSlot.appendChild(btnSvg);
  viewer.extraSlot.appendChild(btnPrint);
})();
`;

    return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="generator" content="RechDoc" />
  <title>${safeTitle}</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' fill='none'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='32' y2='32' gradientUnits='userSpaceOnUse'%3E%3Cstop offset='0%25' stop-color='%232563eb'/%3E%3Cstop offset='100%25' stop-color='%237c3aed'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='32' height='32' rx='8' fill='url(%23g)'/%3E%3Cpath d='M10.5 15C13.8 15 13.8 10.5 16.8 10.5' stroke='%23fff' stroke-width='2' stroke-linecap='round'/%3E%3Cpath d='M10.5 17C14.5 17 15 22.5 19.2 22.5' stroke='%23fff' stroke-opacity='.88' stroke-width='2' stroke-linecap='round'/%3E%3Ccircle cx='8' cy='16' r='3.2' fill='%23fff'/%3E%3Ccircle cx='21' cy='10.5' r='4.2' fill='%23fff' fill-opacity='.16' stroke='%23fff' stroke-width='2.1'/%3E%3Ccircle cx='21' cy='10.5' r='1.9' fill='%23fbbf24'/%3E%3Cpath d='M24 13.5L26.8 16.3' stroke='%23fff' stroke-width='2.2' stroke-linecap='round'/%3E%3Ccircle cx='21.5' cy='22.5' r='2.7' fill='%2334d399' stroke='%23fff' stroke-width='1.2'/%3E%3C/svg%3E" />
  <style>
    html, body, #app {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="text/markdown" id="rechdoc-source">${safeMarkdown}</script>
  <script>${escapeScriptClosing(runtimeBundle)}</script>
  <script>${escapeScriptClosing(bootScript)}</script>
</body>
</html>
`;
  }

  return {
    generateStandaloneHtml,
  };
});
