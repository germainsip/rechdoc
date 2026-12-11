import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseMarkdown } = require('../src/parser.js');
const {
  updateNodeText,
  toggleTaskCheckbox,
  addChildNode,
  addSiblingNode,
  deleteNode,
} = require('../src/serializer.js');

test('updates node text while preserving heading level, checkbox, and fold directive', () => {
  const md = `# Racine
## Ancien Titre <!-- markmap: fold -->
- [ ] Ancienne tâche`;

  let ast = parseMarkdown(md);
  const branch = ast.root.children[0];
  const updated1 = updateNodeText(md, branch, 'Nouveau Titre');
  assert.ok(updated1.includes('## Nouveau Titre <!-- markmap: fold -->'));

  ast = parseMarkdown(updated1);
  const task = ast.root.children[0].children[0];
  const updated2 = toggleTaskCheckbox(updated1, task);
  assert.ok(updated2.includes('- [x] Ancienne tâche'));
});

test('adds child, sibling, and deletes subtree cleanly', () => {
  const md = `# Racine
- Parent
  - Enfant existant
- Autre`;

  let ast = parseMarkdown(md);
  const parent = ast.root.children[0];
  const withChild = addChildNode(md, parent, 'Nouvel enfant');
  assert.equal(
    withChild,
    `# Racine
- Parent
  - Enfant existant
  - Nouvel enfant
- Autre`
  );

  ast = parseMarkdown(withChild);
  const firstChild = ast.root.children[0].children[0];
  const withSibling = addSiblingNode(withChild, firstChild, ast.root, 'Frère');
  assert.equal(
    withSibling,
    `# Racine
- Parent
  - Enfant existant
  - Frère
  - Nouvel enfant
- Autre`
  );

  ast = parseMarkdown(withSibling);
  const parentToDelete = ast.root.children[0];
  const deleted = deleteNode(withSibling, parentToDelete);
  assert.equal(
    deleted,
    `# Racine
- Autre`
  );
});
