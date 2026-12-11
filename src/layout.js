(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.layout = factory;
  const api = factory();
  root.RechDoc.layout = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createLayoutModule() {
  const PALETTE = [
    '#2563eb', // blue
    '#059669', // emerald
    '#d97706', // amber
    '#db2777', // pink
    '#7c3aed', // violet
    '#0891b2', // cyan
    '#dc2626', // red
    '#65a30d', // lime
  ];

  function countDescendants(node) {
    let count = 0;
    for (const child of node.children || []) {
      count += 1 + countDescendants(child);
    }
    return count;
  }

  function defaultMeasure(node, maxWidth) {
    const text = node.plainText || ' ';
    const fontSize = node.depth === 0 ? 16 : node.depth === 1 ? 14 : 13;
    const avgCharWidth = fontSize * 0.56;
    const padX = node.depth === 0 ? 32 : 20;
    const extraBadge = node.checkbox ? 22 : 0;

    if (node.isCodeBlock) {
      const codeLines = String(node.rawText || '').split('\n');
      const maxChars = Math.max(12, ...codeLines.map((l) => l.length));
      const w = Math.min(Math.max(140, maxWidth + 40), maxChars * 7.6 + 24);
      const h = Math.max(36, codeLines.length * 18 + 20);
      return { width: Math.ceil(w), height: Math.ceil(h) };
    }

    const rawTextWidth = text.length * avgCharWidth;
    const maxContentWidth = Math.max(100, maxWidth - padX);
    const lines = Math.max(1, Math.ceil(rawTextWidth / maxContentWidth));
    const width = Math.min(maxWidth, Math.max(54, Math.ceil(rawTextWidth + padX + extraBadge)));
    const lineHeight = node.depth === 0 ? 22 : 20;
    const padY = node.depth === 0 ? 16 : 10;
    const height = Math.ceil(lines * lineHeight + padY);
    return { width, height };
  }

  function buildVisibleTree(node, collapsedSet, visibleFilterSet, colorIndex, colorFreezeLevel, measureFn, maxWidth) {
    if (visibleFilterSet && !visibleFilterSet.has(node.id)) {
      return null;
    }

    const isCollapsed = collapsedSet.has(node.id) && (node.children || []).length > 0;
    const size = measureFn(node, maxWidth);

    const effectiveColor =
      node.depth === 0
        ? '#3b82f6'
        : PALETTE[colorIndex % PALETTE.length];

    const layoutNode = {
      id: node.id,
      data: node,
      depth: node.depth,
      width: size.width,
      height: size.height,
      color: effectiveColor,
      isCollapsed,
      hasChildren: (node.children || []).length > 0,
      hiddenCount: isCollapsed ? countDescendants(node) : 0,
      children: [],
      x: 0,
      y: 0,
      dir: 1,
      subtreeHeight: size.height,
    };

    if (!isCollapsed) {
      const rawChildren = node.children || [];
      let childBranchIdx = 0;
      for (const child of rawChildren) {
        const nextColorIdx =
          child.depth < colorFreezeLevel
            ? (node.depth === 0 ? childBranchIdx : colorIndex + childBranchIdx)
            : colorIndex;
        const childLayout = buildVisibleTree(
          child,
          collapsedSet,
          visibleFilterSet,
          nextColorIdx,
          colorFreezeLevel,
          measureFn,
          maxWidth
        );
        if (childLayout) {
          layoutNode.children.push(childLayout);
        }
        childBranchIdx++;
      }
    }

    return layoutNode;
  }

  function computeSubtreeHeight(lNode, spacingV) {
    if (!lNode.children.length) {
      lNode.subtreeHeight = lNode.height;
      return lNode.subtreeHeight;
    }
    let total = 0;
    for (let i = 0; i < lNode.children.length; i++) {
      total += computeSubtreeHeight(lNode.children[i], spacingV);
      if (i > 0) total += spacingV;
    }
    lNode.subtreeHeight = Math.max(lNode.height, total);
    return lNode.subtreeHeight;
  }

  function positionSubtree(lNode, xEdge, centerY, dir, spacingH, spacingV) {
    lNode.dir = dir;
    lNode.y = centerY;
    if (lNode.depth === 0) {
      lNode.x = 0;
    } else if (dir === 1) {
      lNode.x = xEdge + lNode.width / 2;
    } else {
      lNode.x = xEdge - lNode.width / 2;
    }

    if (!lNode.children.length) return;

    let childrenBlockHeight = 0;
    for (let i = 0; i < lNode.children.length; i++) {
      childrenBlockHeight += lNode.children[i].subtreeHeight;
      if (i > 0) childrenBlockHeight += spacingV;
    }

    let cursorY = centerY - childrenBlockHeight / 2;
    const nextEdge =
      lNode.depth === 0
        ? dir * (lNode.width / 2 + spacingH)
        : dir === 1
          ? lNode.x + lNode.width / 2 + spacingH
          : lNode.x - lNode.width / 2 - spacingH;

    for (const child of lNode.children) {
      const childCenterY = cursorY + child.subtreeHeight / 2;
      positionSubtree(child, nextEdge, childCenterY, dir, spacingH, spacingV);
      cursorY += child.subtreeHeight + spacingV;
    }
  }

  function layoutMindMap(rootAstNode, config = {}) {
    if (!rootAstNode) {
      return { nodes: [], links: [], bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 } };
    }

    const mode = config.layout === 'bilateral' ? 'bilateral' : 'tree';
    const maxWidth = Number(config.maxWidth) > 80 ? Number(config.maxWidth) : 280;
    const spacingH = Number(config.spacingHorizontal) > 20 ? Number(config.spacingHorizontal) : 76;
    const spacingV = Number(config.spacingVertical) >= 4 ? Number(config.spacingVertical) : 12;
    const colorFreezeLevel = Number(config.colorFreezeLevel) >= 1 ? Number(config.colorFreezeLevel) : 2;
    const collapsedSet = config.collapsedIds instanceof Set ? config.collapsedIds : new Set();
    const visibleFilterSet = config.visibleNodeIds instanceof Set ? config.visibleNodeIds : null;
    const measureFn = typeof config.measureFn === 'function' ? config.measureFn : defaultMeasure;

    const layoutRoot = buildVisibleTree(
      rootAstNode,
      collapsedSet,
      visibleFilterSet,
      0,
      colorFreezeLevel,
      measureFn,
      maxWidth
    );

    if (!layoutRoot) {
      return { nodes: [], links: [], bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 } };
    }

    if (mode === 'bilateral' && layoutRoot.children.length > 1) {
      // Compute subtree heights first so we can balance left & right sides
      for (const child of layoutRoot.children) {
        computeSubtreeHeight(child, spacingV);
      }

      const rightChildren = [];
      const leftChildren = [];
      let rightWeight = 0;
      let leftWeight = 0;

      // Preserve top-to-bottom reading order cleanly: first half on right, second half on left,
      // or greedy balance while keeping relative order within each side
      for (const child of layoutRoot.children) {
        if (rightWeight <= leftWeight) {
          rightChildren.push(child);
          rightWeight += child.subtreeHeight + spacingV;
        } else {
          leftChildren.push(child);
          leftWeight += child.subtreeHeight + spacingV;
        }
      }

      layoutRoot.x = 0;
      layoutRoot.y = 0;
      layoutRoot.dir = 1;

      const placeSide = (sideChildren, dir) => {
        if (!sideChildren.length) return;
        let blockH = 0;
        for (let i = 0; i < sideChildren.length; i++) {
          blockH += sideChildren[i].subtreeHeight;
          if (i > 0) blockH += spacingV;
        }
        let cursorY = -blockH / 2;
        const startEdge = dir * (layoutRoot.width / 2 + spacingH);
        for (const child of sideChildren) {
          const cy = cursorY + child.subtreeHeight / 2;
          positionSubtree(child, startEdge, cy, dir, spacingH, spacingV);
          cursorY += child.subtreeHeight + spacingV;
        }
      };

      placeSide(rightChildren, 1);
      placeSide(leftChildren, -1);
    } else {
      computeSubtreeHeight(layoutRoot, spacingV);
      positionSubtree(layoutRoot, 0, 0, 1, spacingH, spacingV);
    }

    const nodes = [];
    const links = [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    function collect(lNode) {
      nodes.push(lNode);
      const halfW = lNode.width / 2;
      const halfH = lNode.height / 2;
      if (lNode.x - halfW < minX) minX = lNode.x - halfW;
      if (lNode.x + halfW > maxX) maxX = lNode.x + halfW;
      if (lNode.y - halfH < minY) minY = lNode.y - halfH;
      if (lNode.y + halfH > maxY) maxY = lNode.y + halfH;

      for (const child of lNode.children) {
        const dir = child.dir || 1;
        const startX =
          lNode.depth === 0
            ? lNode.x + dir * (lNode.width / 2)
            : dir === 1
              ? lNode.x + lNode.width / 2
              : lNode.x - lNode.width / 2;
        const startY = lNode.y;
        const endX = dir === 1 ? child.x - child.width / 2 : child.x + child.width / 2;
        const endY = child.y;

        links.push({
          id: `${lNode.id}__${child.id}`,
          source: lNode,
          target: child,
          startX,
          startY,
          endX,
          endY,
          color: child.color,
          depth: child.depth,
        });
        collect(child);
      }
    }

    collect(layoutRoot);

    return {
      root: layoutRoot,
      nodes,
      links,
      bounds: {
        minX,
        minY,
        maxX,
        maxY,
        width: maxX - minX,
        height: maxY - minY,
      },
    };
  }

  return {
    PALETTE,
    defaultMeasure,
    layoutMindMap,
  };
});
