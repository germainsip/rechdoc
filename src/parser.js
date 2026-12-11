(function (root, factory) {
  root.RechDoc = root.RechDoc || {};
  root.RechDoc._factories = root.RechDoc._factories || {};
  root.RechDoc._factories.parser = factory;
  const api = factory();
  root.RechDoc.parser = api;
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function createParserModule() {
  const DEFAULT_OPTIONS = {
    colorFreezeLevel: 2,
    initialExpandLevel: -1,
    maxWidth: 280,
    spacingHorizontal: 76,
    spacingVertical: 10,
    layout: 'tree',
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url) {
    const trimmed = String(url || '').trim();
    if (!trimmed) return '#';
    if (/^(https?:|mailto:|tel:|#|\/)/i.test(trimmed)) {
      return trimmed;
    }
    return '#';
  }

  /**
   * Parse simple YAML frontmatter supporting scalar values and nested `markmap:` options.
   */
  function parseFrontmatter(markdown) {
    const normalized = String(markdown || '').replace(/\r\n?/g, '\n');
    const lines = normalized.split('\n');
    if (lines[0] !== '---') {
      return {
        frontmatter: {},
        options: { ...DEFAULT_OPTIONS },
        bodyStartLine: 0,
        lines,
      };
    }

    let endLine = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        endLine = i;
        break;
      }
    }

    if (endLine === -1) {
      return {
        frontmatter: {},
        options: { ...DEFAULT_OPTIONS },
        bodyStartLine: 0,
        lines,
      };
    }

    const frontmatter = {};
    const options = { ...DEFAULT_OPTIONS };
    let currentSection = null;

    for (let i = 1; i < endLine; i++) {
      const line = lines[i];
      if (!line.trim() || line.trim().startsWith('#')) continue;

      const indentMatch = line.match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1].length : 0;
      const kvMatch = line.trim().match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (!kvMatch) continue;

      const key = kvMatch[1];
      let rawVal = kvMatch[2].trim();

      if (indent === 0 && rawVal === '') {
        currentSection = key;
        if (!frontmatter[key]) frontmatter[key] = {};
        continue;
      }

      const parsedVal = parseYamlScalar(rawVal);
      if (indent > 0 && currentSection) {
        if (typeof frontmatter[currentSection] !== 'object' || frontmatter[currentSection] === null) {
          frontmatter[currentSection] = {};
        }
        frontmatter[currentSection][key] = parsedVal;
        if (currentSection === 'markmap' && key in options) {
          options[key] = parsedVal;
        }
      } else {
        currentSection = null;
        frontmatter[key] = parsedVal;
        if (key in options) {
          options[key] = parsedVal;
        }
      }
    }

    return {
      frontmatter,
      options,
      bodyStartLine: endLine + 1,
      lines,
    };
  }

  function parseYamlScalar(val) {
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      return val.slice(1, -1);
    }
    if (val === 'true') return true;
    if (val === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(val)) return Number(val);
    return val;
  }

  /**
   * Convert inline Markdown + safe inline HTML subset to sanitized HTML and plain text.
   */
  function renderInlineMarkdown(raw) {
    let text = String(raw || '');
    const codeTokens = [];
    const htmlTokens = [];

    // Extract inline code first so formatting inside backticks is not interpreted
    text = text.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    // Extract safe inline HTML tags (<a>, <b>, <strong>, <i>, <em>, <code>, <mark>, <del>, <span>, <br>)
    text = text.replace(/<br\s*\/?>/gi, () => {
      const idx = htmlTokens.length;
      htmlTokens.push('<br>');
      return `\u0000HTML${idx}\u0000`;
    });

    text = text.replace(
      /<a\s+[^>]*href=(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi,
      (_, _q, href, inner) => {
        const idx = htmlTokens.length;
        const safeHref = escapeHtml(sanitizeUrl(href));
        htmlTokens.push(
          `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${escapeHtml(inner)}</a>`
        );
        return `\u0000HTML${idx}\u0000`;
      }
    );

    text = text.replace(
      /<(\/?)(b|strong|i|em|code|mark|del|u|sup|sub|span)\b[^>]*>/gi,
      (_, slash, tag) => {
        const idx = htmlTokens.length;
        htmlTokens.push(`<${slash}${tag.toLowerCase()}>`);
        return `\u0000HTML${idx}\u0000`;
      }
    );

    // Markdown links [label](url)
    const linkTokens = [];
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/g, (_, label, urlPart) => {
      const url = urlPart.replace(/\s+"[^"]*"$/, '');
      const idx = linkTokens.length;
      const safeHref = escapeHtml(sanitizeUrl(url));
      linkTokens.push(
        `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
      );
      return `\u0000LINK${idx}\u0000`;
    });

    // Bare URLs
    text = text.replace(/(^|\s)(https?:\/\/[^\s<)]+)/g, (_, prefix, url) => {
      const idx = linkTokens.length;
      const safeHref = escapeHtml(sanitizeUrl(url));
      linkTokens.push(
        `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`
      );
      return `${prefix}\u0000LINK${idx}\u0000`;
    });

    // Escape remaining raw HTML characters
    text = escapeHtml(text);

    // Inline formatting
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    text = text.replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,;:!?])/g, '$1<em>$2</em>');
    text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    text = text.replace(/==([^=]+)==/g, '<mark class="md-hl">$1</mark>');

    // Inline hashtags like #important or #v2-api (not inside entities or URLs)
    text = text.replace(/(^|\s)(#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]{2,})/g, '$1<span class="md-tag" data-tag="$2">$2</span>');

    // Restore tokens
    text = text.replace(/\u0000LINK(\d+)\u0000/g, (_, i) => linkTokens[Number(i)] || '');
    text = text.replace(/\u0000HTML(\d+)\u0000/g, (_, i) => htmlTokens[Number(i)] || '');
    text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || '');

    return text;
  }

  function extractPlainText(htmlOrMarkdown) {
    // Strip HTML tags after rendering inline markdown so links/bold/tags yield clean readable text
    const html = renderInlineMarkdown(htmlOrMarkdown);
    return html
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripFoldDirectives(text) {
    let fold = false;
    let foldAll = false;
    let cleaned = text;
    if (/<!--\s*(?:markmap:\s*)?foldAll\s*-->/i.test(cleaned)) {
      foldAll = true;
      fold = true;
      cleaned = cleaned.replace(/<!--\s*(?:markmap:\s*)?foldAll\s*-->/gi, '');
    }
    if (/<!--\s*(?:markmap:\s*)?fold\s*-->/i.test(cleaned)) {
      fold = true;
      cleaned = cleaned.replace(/<!--\s*(?:markmap:\s*)?fold\s*-->/gi, '');
    }
    return { text: cleaned.trim(), fold, foldAll };
  }

  function extractTags(raw) {
    const tags = [];
    const cleaned = String(raw || '').replace(/`[^`]+`/g, '').replace(/\[[^\]]+\]\([^)]+\)/g, '');
    const re = /(?:^|\s)(#[A-Za-zÀ-ÖØ-öø-ÿ0-9_-]{2,})/g;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      if (!tags.includes(m[1])) tags.push(m[1]);
    }
    return tags;
  }

  function createNode({
    id,
    kind,
    rawText,
    lineStart,
    lineEnd,
    indent = 0,
    marker = '',
    headingLevel = 0,
    checkbox = null,
    fold = false,
    foldAll = false,
    isCodeBlock = false,
    codeLang = '',
    depth = 0,
  }) {
    const html = isCodeBlock
      ? `<pre class="md-code-block" data-lang="${escapeHtml(codeLang)}"><code>${escapeHtml(rawText)}</code></pre>`
      : renderInlineMarkdown(rawText);
    const plainText = isCodeBlock ? rawText.replace(/\s+/g, ' ').trim() : extractPlainText(rawText);

    return {
      id,
      kind,
      rawText,
      plainText,
      html,
      tags: isCodeBlock ? [] : extractTags(rawText),
      lineStart,
      lineEnd,
      indent,
      marker,
      headingLevel,
      checkbox,
      isCodeBlock,
      codeLang,
      depth,
      payload: {
        fold,
        foldAll,
      },
      children: [],
    };
  }

  function normalizeIndent(ws) {
    return ws.replace(/\t/g, '  ').length;
  }

  /**
   * Parse Markmap-compatible Markdown into a tree AST.
   */
  function parseMarkdown(markdown) {
    const { frontmatter, options, bodyStartLine, lines } = parseFrontmatter(markdown);
    let nodeCounter = 0;
    const nextId = () => `n_${++nodeCounter}`;

    const topItems = [];
    const headingStack = []; // { level, node }
    let listStack = []; // { indent, node }
    let lastNode = null;

    let i = bodyStartLine;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      // Skip blank lines or standalone comments / horizontal rules
      if (!trimmed || /^<!--[\s\S]*-->$/.test(trimmed) || /^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        i++;
        continue;
      }

      // Fenced code block attached to lastNode or current heading
      const fenceMatch = line.match(/^(\s*)(```+|~~~+)(.*)$/);
      if (fenceMatch) {
        const fence = fenceMatch[2];
        const lang = fenceMatch[3].trim();
        const codeLines = [];
        const startLine = i;
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) {
          codeLines.push(lines[i]);
          i++;
        }
        const endLine = i < lines.length ? i : lines.length - 1;
        i++;

        const codeNode = createNode({
          id: nextId(),
          kind: 'code',
          rawText: codeLines.join('\n'),
          lineStart: startLine,
          lineEnd: endLine,
          indent: normalizeIndent(fenceMatch[1]),
          marker: fence,
          isCodeBlock: true,
          codeLang: lang,
        });

        const parent =
          listStack.length > 0
            ? listStack[listStack.length - 1].node
            : headingStack.length > 0
              ? headingStack[headingStack.length - 1].node
              : null;
        if (parent) {
          parent.children.push(codeNode);
        } else {
          topItems.push(codeNode);
        }
        continue;
      }

      // Heading (# to ######)
      const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const { text, fold, foldAll } = stripFoldDirectives(headingMatch[2]);
        const node = createNode({
          id: nextId(),
          kind: 'heading',
          rawText: text,
          lineStart: i,
          lineEnd: i,
          indent: 0,
          marker: headingMatch[1],
          headingLevel: level,
          fold,
          foldAll,
        });

        while (headingStack.length > 0 && headingStack[headingStack.length - 1].level >= level) {
          headingStack.pop();
        }
        if (headingStack.length > 0) {
          headingStack[headingStack.length - 1].node.children.push(node);
        } else {
          topItems.push(node);
        }
        headingStack.push({ level, node });
        listStack = [];
        lastNode = node;
        i++;
        continue;
      }

      // List item (-, *, +, or 1. / 1))
      const listMatch = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
      if (listMatch) {
        const indent = normalizeIndent(listMatch[1]);
        const marker = listMatch[2];
        let body = listMatch[3];
        let checkbox = null;

        const cbMatch = body.match(/^\[( |x|X)\]\s+(.*)$/);
        if (cbMatch) {
          checkbox = cbMatch[1].toLowerCase() === 'x' ? 'done' : 'todo';
          body = cbMatch[2];
        }

        const { text, fold, foldAll } = stripFoldDirectives(body);
        const node = createNode({
          id: nextId(),
          kind: 'list',
          rawText: text,
          lineStart: i,
          lineEnd: i,
          indent,
          marker,
          checkbox,
          fold,
          foldAll,
        });

        while (listStack.length > 0 && listStack[listStack.length - 1].indent >= indent) {
          listStack.pop();
        }

        if (listStack.length > 0) {
          listStack[listStack.length - 1].node.children.push(node);
        } else if (headingStack.length > 0) {
          headingStack[headingStack.length - 1].node.children.push(node);
        } else {
          topItems.push(node);
        }

        listStack.push({ indent, node });
        lastNode = node;
        i++;
        continue;
      }

      // Blockquote or plain paragraph continuation
      const quoteMatch = line.match(/^\s*>\s?(.*)$/);
      const contentLine = quoteMatch ? quoteMatch[1] : trimmed;
      if (lastNode && lastNode.kind === 'list' && /^\s{2,}/.test(line)) {
        // Multi-line continuation of previous list item
        const { text: extra, fold, foldAll } = stripFoldDirectives(contentLine);
        lastNode.rawText = `${lastNode.rawText} ${extra}`.trim();
        lastNode.html = renderInlineMarkdown(lastNode.rawText);
        lastNode.plainText = extractPlainText(lastNode.rawText);
        lastNode.tags = extractTags(lastNode.rawText);
        lastNode.lineEnd = i;
        if (fold) lastNode.payload.fold = true;
        if (foldAll) lastNode.payload.foldAll = true;
      } else {
        const { text, fold, foldAll } = stripFoldDirectives(contentLine);
        const node = createNode({
          id: nextId(),
          kind: 'paragraph',
          rawText: text,
          lineStart: i,
          lineEnd: i,
          indent: 0,
          marker: quoteMatch ? '>' : '',
          fold,
          foldAll,
        });
        if (headingStack.length > 0) {
          headingStack[headingStack.length - 1].node.children.push(node);
        } else {
          topItems.push(node);
        }
        lastNode = node;
      }
      i++;
    }

    // Build single root node
    let rootNode;
    if (topItems.length === 1 && !frontmatter.title) {
      rootNode = topItems[0];
      rootNode.isRoot = true;
    } else if (topItems.length === 1 && frontmatter.title && topItems[0].headingLevel === 1) {
      rootNode = topItems[0];
      rootNode.isRoot = true;
    } else {
      const rootTitle = frontmatter.title ? String(frontmatter.title) : 'Carte mentale';
      rootNode = createNode({
        id: 'n_root',
        kind: 'root',
        rawText: rootTitle,
        lineStart: -1,
        lineEnd: -1,
        headingLevel: 0,
      });
      rootNode.isRoot = true;
      rootNode.children = topItems;
    }

    // Assign depths, parent references (via map if needed, kept acyclic in tree), and foldAll / initialExpandLevel
    const nodeMap = {};
    let totalNodes = 0;

    function annotate(node, depth, parentFoldAll) {
      node.depth = depth;
      totalNodes++;
      nodeMap[node.id] = node;

      if (parentFoldAll) {
        node.payload.fold = true;
      }
      if (
        options.initialExpandLevel > 0 &&
        depth >= options.initialExpandLevel &&
        node.children.length > 0
      ) {
        node.payload.fold = true;
      }

      const propagateFoldAll = parentFoldAll || node.payload.foldAll;
      for (const child of node.children) {
        annotate(child, depth + 1, propagateFoldAll);
      }
    }

    annotate(rootNode, 0, false);

    return {
      root: rootNode,
      nodeMap,
      totalNodes,
      frontmatter,
      options,
    };
  }

  return {
    DEFAULT_OPTIONS,
    escapeHtml,
    sanitizeUrl,
    parseFrontmatter,
    renderInlineMarkdown,
    extractPlainText,
    parseMarkdown,
  };
});
