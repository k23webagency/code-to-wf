import { generateId, groupWarnings } from './utils';
import { parseCSS } from './css-parser';
import { parseElement, extractUsedClasses } from './html-parser';
import type { ConversionResult, Warning, WebflowNode, WebflowStyle } from './types';

export type { ConversionResult, Warning, WebflowNode, WebflowStyle };

function processJS(js: string, warnings: Warning[]): string {
  if (!js.trim()) return '';

  // Detect ES modules
  const hasImport = /^\s*import\s+/m.test(js);
  const hasExport = /^\s*export\s+/m.test(js);

  if (hasImport || hasExport) {
    warnings.push({
      type: 'error',
      title: 'ES модули не поддерживаются',
      message: 'Обнаружены import/export выражения',
      details: 'Webflow не поддерживает ES модули напрямую',
      suggestion: 'Используйте глобальные библиотеки или bundler',
    });
    // Auto-remove import/export for best-effort
    return js
      .replace(/^\s*import\s+[^\n]+\n?/gm, '')
      .replace(/^\s*export\s+default\s+/gm, '')
      .replace(/^\s*export\s+\{[^}]*\}[^\n]*\n?/gm, '')
      .replace(/^\s*export\s+/gm, '');
  }

  // Detect import map
  if (js.includes('"imports"') && js.includes('{')) {
    warnings.push({
      type: 'warning',
      title: 'Import Map обнаружен',
      message: 'Import Map удалён из кода',
      suggestion: 'Используйте прямые ссылки на CDN вместо Import Map',
    });
  }

  return js;
}

function createServiceContainer(
  missingClasses: string[],
  allNodes: WebflowNode[],
): WebflowNode {
  const serviceNodes: WebflowNode[] = missingClasses.map((cls) => {
    const n: WebflowNode = {
      _id: generateId(),
      type: 'Block',
      tag: 'div',
      classes: [cls],
      children: [],
      data: { text: false, tag: 'div' },
    };
    allNodes.push(n);
    return n;
  });

  const containerId = generateId();
  const container: WebflowNode = {
    _id: containerId,
    type: 'Block',
    tag: 'div',
    classes: [],
    children: serviceNodes.map((n) => n._id),
    data: { text: false, tag: 'div', attr: { 'aria-hidden': 'true', style: 'display:none' } },
  };
  allNodes.push(container);
  return container;
}

function createEmbedNode(html: string, allNodes: WebflowNode[]): WebflowNode {
  const node: WebflowNode = {
    _id: generateId(),
    type: 'HtmlEmbed',
    tag: 'div',
    classes: [],
    children: [],
    v: html,
    data: {
      embed: { type: 'html', meta: { html, script: false } },
      text: false,
      tag: 'div',
      attr: {},
      xattr: [],
    },
  };
  allNodes.push(node);
  return node;
}

export function convertToWebflow(
  html: string,
  css: string,
  js: string,
): ConversionResult {
  const warnings: Warning[] = [];
  const allNodes: WebflowNode[] = [];

  // Process JS
  const processedJS = processJS(js, warnings);

  // Parse CSS
  const { styles, complexCSS, warnings: cssWarnings } = parseCSS(css);
  warnings.push(...cssWarnings);

  // Parse HTML
  const domParser = new DOMParser();
  const doc = domParser.parseFromString(
    `<!DOCTYPE html><html><body>${html}</body></html>`,
    'text/html',
  );

  const htmlRootNodes: WebflowNode[] = [];

  Array.from(doc.body.childNodes).forEach((child) => {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const node = parseElement(child as Element, warnings, allNodes);
      htmlRootNodes.push(node);
    } else if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent?.trim() ?? '';
      if (text) {
        // Wrap orphan text in paragraph
        const textNode: WebflowNode = {
          _id: generateId(),
          text,
          classes: [],
          children: [],
        };
        allNodes.push(textNode);
        const para: WebflowNode = {
          _id: generateId(),
          type: 'Paragraph',
          tag: 'p',
          classes: [],
          children: [textNode._id],
          data: { text: true, tag: 'p' },
        };
        allNodes.push(para);
        htmlRootNodes.push(para);
      }
    }
  });

  // Find classes used in HTML but missing from CSS (and vice versa)
  const usedClasses = extractUsedClasses(allNodes);
  const styleNames = new Set(styles.filter((s) => !s.comb).map((s) => s.name));

  const missingInCss = [...usedClasses].filter((cls) => !styleNames.has(cls));
  if (missingInCss.length > 0) {
    // No warning - it's fine to have classes without styles
  }

  const missingInHtml = [...styleNames].filter((cls) => !usedClasses.has(cls));
  if (missingInHtml.length > 0) {
    // Create service container so Webflow registers these styles
    const serviceContainer = createServiceContainer(missingInHtml, allNodes);
    htmlRootNodes.push(serviceContainer);
  }

  // Create HTML Embed for complex CSS
  if (complexCSS.trim()) {
    const styleHtml = `<style>\n${complexCSS}\n</style>`;
    const embedNode = createEmbedNode(styleHtml, allNodes);
    htmlRootNodes.push(embedNode);

    warnings.push({
      type: 'info',
      title: 'Часть CSS помещена в HTML Embed',
      message:
        'Сложные селекторы, @keyframes и нестандартные media queries конвертированы в HTML Embed',
      details:
        'Они будут работать, но недоступны для редактирования через Style Panel',
    });
  }

  // Create JS embed
  if (processedJS.trim()) {
    const jsHtml = `<script>\n${processedJS}\n</script>`;
    const jsEmbed = createEmbedNode(jsHtml, allNodes);
    // Mark as script
    jsEmbed.data!.embed!.meta.script = true;
    jsEmbed.v = jsHtml;
    htmlRootNodes.push(jsEmbed);
  }

  // Build final node list: root nodes first
  // allNodes already has everything pushed during parsing;
  // we need to order them: all collected allNodes is the flat list
  // nodes array in payload = all flat nodes
  const nodesArr = allNodes;

  const groupedWarnings = groupWarnings(warnings);

  return {
    data: {
      type: '@webflow/XscpData',
      payload: {
        nodes: nodesArr,
        styles,
        assets: [],
        ix1: [],
        ix2: { interactions: [], events: [] },
      },
    },
    warnings: groupedWarnings,
    success: true,
  };
}
