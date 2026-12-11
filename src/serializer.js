(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.serializer = factory;
  const api = factory();
  root.RechDoc.serializer = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createSerializerModule() {
  function splitLines(markdown) {
    return String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  }

  function getSubtreeEndLine(node) {
    let maxLine = typeof node.lineEnd === 'number' ? node.lineEnd : -1;
    if (node.children && node.children.length > 0) {
      for (const child of node.children) {
        const childEnd = getSubtreeEndLine(child);
        if (childEnd > maxLine) maxLine = childEnd;
      }
    }
    return maxLine;
  }

  function findParentNode(rootNode, targetId, parent = null) {
    if (!rootNode) return null;
    if (rootNode.id === targetId) return parent;
    for (const child of rootNode.children || []) {
      const found = findParentNode(child, targetId, rootNode);
      if (found) return found;
    }
    return null;
  }

  function detectIndentUnit(lines) {
    for (const line of lines) {
      const m = line.match(/^(\s+)[-*+]/);
      if (m) {
        const len = m[1].replace(/\t/g, '  ').length;
        if (len === 2 || len === 4) return ' '.repeat(len);
      }
    }
    return '  ';
  }

  function formatNodeLine(node, newText) {
    const cleanText = String(newText || '').replace(/\r?\n/g, ' ').trim() || 'Nouveau nœud';
    const foldSuffix = node.payload && node.payload.foldAll
      ? ' <!-- markmap: foldAll -->'
      : node.payload && node.payload.fold
        ? ' <!-- markmap: fold -->'
        : '';

    if (node.kind === 'heading') {
      const hashes = '#'.repeat(Math.max(1, Math.min(6, node.headingLevel || 1)));
      return `${hashes} ${cleanText}${foldSuffix}`;
    }

    if (node.kind === 'list') {
      const indentStr = ' '.repeat(Math.max(0, node.indent || 0));
      const marker = node.marker || '-';
      const cb =
        node.checkbox === 'done'
          ? '[x] '
          : node.checkbox === 'todo'
            ? '[ ] '
            : '';
      return `${indentStr}${marker} ${cb}${cleanText}${foldSuffix}`;
    }

    if (node.kind === 'paragraph') {
      const prefix = node.marker === '>' ? '> ' : '';
      return `${prefix}${cleanText}${foldSuffix}`;
    }

    return `# ${cleanText}`;
  }

  function updateNodeText(markdown, node, newText) {
    if (!node) return markdown;
    const lines = splitLines(markdown);

    if (node.kind === 'root' && node.lineStart < 0) {
      // Synthetic root without a heading line: prepend a # heading after frontmatter
      const clean = String(newText || '').trim() || 'Carte mentale';
      if (lines[0] === '---') {
        const endFm = lines.indexOf('---', 1);
        if (endFm !== -1) {
          lines.splice(endFm + 1, 0, `# ${clean}`);
          return lines.join('\n');
        }
      }
      return `# ${clean}\n${lines.join('\n')}`;
    }

    if (node.lineStart < 0 || node.lineStart >= lines.length) return markdown;
    const formatted = formatNodeLine(node, newText);
    const removeCount = Math.max(1, node.lineEnd - node.lineStart + 1);
    lines.splice(node.lineStart, removeCount, formatted);
    return lines.join('\n');
  }

  function toggleTaskCheckbox(markdown, node) {
    if (!node || node.kind !== 'list' || !node.checkbox || node.lineStart < 0) {
      return markdown;
    }
    const nextCheckbox = node.checkbox === 'done' ? 'todo' : 'done';
    const updatedNode = { ...node, checkbox: nextCheckbox };
    return updateNodeText(markdown, updatedNode, node.rawText);
  }

  function addChildNode(markdown, parentNode, childText = 'Nouvelle idée') {
    if (!parentNode) return markdown;
    const lines = splitLines(markdown);
    const indentUnit = detectIndentUnit(lines);
    const cleanText = String(childText || '').trim() || 'Nouvelle idée';

    let newLine = '';
    if (parentNode.kind === 'root' && parentNode.lineStart < 0) {
      newLine = `- ${cleanText}`;
      lines.push(newLine);
      return lines.join('\n');
    }

    const hasHeadingChildren = (parentNode.children || []).some((c) => c.kind === 'heading');
    if (parentNode.kind === 'heading' && hasHeadingChildren && parentNode.headingLevel < 6) {
      newLine = `${'#'.repeat(parentNode.headingLevel + 1)} ${cleanText}`;
    } else if (parentNode.kind === 'heading') {
      newLine = `- ${cleanText}`;
    } else {
      const childIndent = ' '.repeat((parentNode.indent || 0) + indentUnit.length);
      newLine = `${childIndent}- ${cleanText}`;
    }

    const insertAfter = getSubtreeEndLine(parentNode);
    const insertIdx = insertAfter >= 0 ? insertAfter + 1 : lines.length;
    lines.splice(insertIdx, 0, newLine);
    return lines.join('\n');
  }

  function addSiblingNode(markdown, targetNode, rootNode, siblingText = 'Nouvelle idée') {
    if (!targetNode || targetNode.isRoot) {
      return addChildNode(markdown, targetNode || rootNode, siblingText);
    }
    const lines = splitLines(markdown);
    const cleanText = String(siblingText || '').trim() || 'Nouvelle idée';

    let newLine = '';
    if (targetNode.kind === 'heading') {
      newLine = `${'#'.repeat(Math.max(1, Math.min(6, targetNode.headingLevel || 2)))} ${cleanText}`;
    } else {
      const indentStr = ' '.repeat(Math.max(0, targetNode.indent || 0));
      const marker = /^\d+/.test(targetNode.marker || '') ? '1.' : targetNode.marker || '-';
      newLine = `${indentStr}${marker} ${cleanText}`;
    }

    const insertAfter = getSubtreeEndLine(targetNode);
    const insertIdx = insertAfter >= 0 ? insertAfter + 1 : lines.length;
    lines.splice(insertIdx, 0, newLine);
    return lines.join('\n');
  }

  function deleteNode(markdown, targetNode) {
    if (!targetNode || targetNode.isRoot || targetNode.lineStart < 0) {
      return markdown;
    }
    const lines = splitLines(markdown);
    const endLine = getSubtreeEndLine(targetNode);
    if (endLine < targetNode.lineStart) return markdown;
    lines.splice(targetNode.lineStart, endLine - targetNode.lineStart + 1);
    return lines.join('\n');
  }

  return {
    getSubtreeEndLine,
    findParentNode,
    updateNodeText,
    toggleTaskCheckbox,
    addChildNode,
    addSiblingNode,
    deleteNode,
  };
});
