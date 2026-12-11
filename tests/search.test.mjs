import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseMarkdown } = require('../src/parser.js');
const { searchMindMap, highlightHtml } = require('../src/search.js');

test('searches accent-insensitively across folded branches and builds breadcrumb paths', () => {
  const md = `# Documentation
## Backend <!-- markmap: fold -->
- Authentification OAuth2
  - État des jetons et sécurité #auth
- Base de données`;

  const ast = parseMarkdown(md);
  const res = searchMindMap(ast.root, 'etat securite');

  assert.equal(res.matches.length, 1);
  const match = res.matches[0];
  assert.deepEqual(match.path, [
    'Documentation',
    'Backend',
    'Authentification OAuth2',
    'État des jetons et sécurité #auth',
  ]);
  assert.ok(res.visibleFilterIds.has(ast.root.id));
  assert.ok(res.visibleFilterIds.has(ast.root.children[0].id));
  assert.ok(res.visibleFilterIds.has(match.nodeId));
});

test('highlights matched terms inside HTML without breaking tags or attributes', () => {
  const html = '<a href="https://etat.gouv.fr">État du système</a>';
  const highlighted = highlightHtml(html, ['etat']);
  assert.ok(highlighted.includes('href="https://etat.gouv.fr"'));
  assert.ok(highlighted.includes('<mark class="search-hl">État</mark>'));
});
