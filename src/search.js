(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.search = factory;
  const api = factory();
  root.RechDoc.search = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createSearchModule() {
  /**
   * Build normalized string AND an index map from normalized index -> original string index
   * so accent-insensitive matches highlight exact accented characters in the original text.
   */
  function normalizeWithMap(str) {
    const input = String(str || '');
    let norm = '';
    const map = [];
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const decomposed = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (let j = 0; j < decomposed.length; j++) {
        norm += decomposed[j];
        map.push(i);
      }
    }
    return { norm, map };
  }

  function normalizeSimple(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function parseQueryTokens(query) {
    const raw = String(query || '').trim();
    if (!raw) return [];
    const tokens = [];
    const re = /"([^"]+)"|(\S+)/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const val = (m[1] || m[2] || '').trim();
      if (val) tokens.push(val);
    }
    return tokens;
  }

  function findTermRanges(text, tokens) {
    const { norm, map } = normalizeWithMap(text);
    const ranges = [];
    let allMatched = true;
    let score = 0;

    for (const tok of tokens) {
      const nTok = normalizeSimple(tok);
      if (!nTok) continue;
      let idx = norm.indexOf(nTok);
      if (idx === -1) {
        allMatched = false;
        break;
      }
      if (idx === 0) score += 3;
      score += 2;
      while (idx !== -1) {
        const origStart = map[idx];
        const origEnd = map[idx + nTok.length - 1] + 1;
        ranges.push({ start: origStart, end: origEnd });
        idx = norm.indexOf(nTok, idx + nTok.length);
      }
    }

    if (!allMatched || ranges.length === 0) return null;

    // Merge overlapping ranges
    ranges.sort((a, b) => a.start - b.start);
    const merged = [ranges[0]];
    for (let i = 1; i < ranges.length; i++) {
      const prev = merged[merged.length - 1];
      if (ranges[i].start <= prev.end) {
        prev.end = Math.max(prev.end, ranges[i].end);
      } else {
        merged.push(ranges[i]);
      }
    }
    return { ranges: merged, score };
  }

  /**
   * Search across the entire AST (including collapsed nodes).
   */
  function searchMindMap(rootNode, query) {
    const tokens = parseQueryTokens(query);
    if (!rootNode || tokens.length === 0) {
      return {
        query: String(query || ''),
        tokens: [],
        matches: [],
        matchIds: new Set(),
        visibleFilterIds: null,
      };
    }

    const matches = [];
    const matchIds = new Set();
    const visibleFilterIds = new Set();

    function walk(node, ancestorNodes) {
      const currentPathNodes = [...ancestorNodes, node];
      const searchable = `${node.plainText || ''} ${(node.tags || []).join(' ')}`.trim();
      const hit = findTermRanges(searchable, tokens);

      if (hit) {
        matchIds.add(node.id);
        for (const anc of currentPathNodes) {
          visibleFilterIds.add(anc.id);
        }
        // Higher score for shallower matches & exact start matches
        const depthBonus = Math.max(0, 5 - node.depth);
        matches.push({
          nodeId: node.id,
          node,
          plainText: node.plainText,
          path: currentPathNodes.map((n) => n.plainText || ''),
          ancestorIds: ancestorNodes.map((n) => n.id),
          ranges: hit.ranges,
          score: hit.score + depthBonus,
        });
      }

      for (const child of node.children || []) {
        walk(child, currentPathNodes);
      }
    }

    walk(rootNode, []);

    return {
      query: String(query || ''),
      tokens,
      matches,
      matchIds,
      visibleFilterIds: matches.length > 0 ? visibleFilterIds : new Set([rootNode.id]),
    };
  }

  /**
   * Highlight search terms inside rendered HTML string without corrupting HTML tags/attributes.
   */
  function highlightHtml(html, tokens) {
    if (!tokens || tokens.length === 0 || !html) return html;
    // Split HTML into tags vs text segments
    const parts = String(html).split(/(<[^>]+>)/g);
    return parts
      .map((part) => {
        if (!part || part.startsWith('<')) return part;
        // Decode basic entities temporarily or match directly on text segment
        const decoded = part
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'");
        const hit = findRangesAnyToken(decoded, tokens);
        if (!hit.length) return part;

        let out = '';
        let cursor = 0;
        for (const r of hit) {
          if (r.start > cursor) {
            out += escapeBasic(decoded.slice(cursor, r.start));
          }
          out += `<mark class="search-hl">${escapeBasic(decoded.slice(r.start, r.end))}</mark>`;
          cursor = r.end;
        }
        if (cursor < decoded.length) {
          out += escapeBasic(decoded.slice(cursor));
        }
        return out;
      })
      .join('');
  }

  function findRangesAnyToken(text, tokens) {
    const { norm, map } = normalizeWithMap(text);
    const ranges = [];
    for (const tok of tokens) {
      const nTok = normalizeSimple(tok);
      if (!nTok) continue;
      let idx = norm.indexOf(nTok);
      while (idx !== -1) {
        ranges.push({
          start: map[idx],
          end: map[idx + nTok.length - 1] + 1,
        });
        idx = norm.indexOf(nTok, idx + nTok.length);
      }
    }
    if (!ranges.length) return [];
    ranges.sort((a, b) => a.start - b.start);
    const merged = [ranges[0]];
    for (let i = 1; i < ranges.length; i++) {
      const prev = merged[merged.length - 1];
      if (ranges[i].start <= prev.end) {
        prev.end = Math.max(prev.end, ranges[i].end);
      } else {
        merged.push(ranges[i]);
      }
    }
    return merged;
  }

  function escapeBasic(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return {
    normalizeSimple,
    parseQueryTokens,
    searchMindMap,
    highlightHtml,
  };
});
