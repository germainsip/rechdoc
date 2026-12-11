import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseMarkdown } = require('../src/parser.js');

test('parses YAML frontmatter, headings, nested lists, checkboxes, and fold directives', () => {
  const md = `---
title: Projet Alpha
markmap:
  colorFreezeLevel: 3
  maxWidth: 240
  layout: bilateral
---

# Racine Alpha

## Branche A <!-- markmap: fold -->
- Élément 1 **gras** et \`code\`
  - [x] Tâche faite #urgent
  - [ ] Tâche à faire [Documentation](https://example.com)
- Élément 2

## Branche B
1. Étape une
2. Étape deux
`;

  const ast = parseMarkdown(md);
  assert.equal(ast.frontmatter.title, 'Projet Alpha');
  assert.equal(ast.options.colorFreezeLevel, 3);
  assert.equal(ast.options.maxWidth, 240);
  assert.equal(ast.options.layout, 'bilateral');

  assert.equal(ast.root.plainText, 'Racine Alpha');
  assert.equal(ast.root.children.length, 2);

  const branchA = ast.root.children[0];
  assert.equal(branchA.plainText, 'Branche A');
  assert.equal(branchA.payload.fold, true);
  assert.equal(branchA.children.length, 2);

  const item1 = branchA.children[0];
  assert.match(item1.html, /<strong>gras<\/strong>/);
  assert.match(item1.html, /<code>code<\/code>/);
  assert.equal(item1.children[0].checkbox, 'done');
  assert.deepEqual(item1.children[0].tags, ['#urgent']);
  assert.equal(item1.children[1].checkbox, 'todo');
  assert.match(item1.children[1].html, /<a href="https:\/\/example\.com"/);
});

test('sanitizes unsafe scripts and javascript: links in inline markdown', () => {
  const md = `# Test Sécurité
- <script>alert(1)</script> [XSS](javascript:alert(1)) <a href="javascript:evil()">bad</a>`;

  const ast = parseMarkdown(md);
  const child = ast.root.children[0];
  assert.ok(!child.html.includes('<script>'));
  assert.ok(!child.html.includes('javascript:'));
});

test('creates synthetic root when multiple H1s or only lists exist', () => {
  const md = `---
title: Carte Sans H1
---
- Item A
  - Sous-item A1
- Item B`;

  const ast = parseMarkdown(md);
  assert.equal(ast.root.kind, 'root');
  assert.equal(ast.root.plainText, 'Carte Sans H1');
  assert.equal(ast.root.children.length, 2);
  assert.equal(ast.root.children[0].children[0].plainText, 'Sous-item A1');
});
