import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/parser.js');
require('../src/layout.js');
require('../src/search.js');
require('../src/renderer.js');
require('../src/viewer-styles.js');
require('../src/viewer-ui.js');
const { generateStandaloneHtml } = require('../src/exporter.js');

test('generates self-contained offline HTML without external URLs and preserves source safely', () => {
  const md = `---
title: Carte Test </script><script>alert(1)</script>
---
# Carte Test
- Branche **principale**
  - Détail recherchable`;

  const html = generateStandaloneHtml(md, { theme: 'dark', layoutMode: 'bilateral' });

  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('<script type="text/markdown" id="rechdoc-source">'));
  assert.ok(!html.includes('https://cdn'));
  assert.ok(!html.includes('http://cdn'));
  assert.ok(!html.includes('</script><script>alert(1)</script>'));
  assert.ok(html.includes('Détail recherchable'));
  assert.ok(html.includes('mountViewer'));
});
