import { generateId, normalizeStyleValue } from './utils';
import type { WebflowStyle, Warning } from './types';

const WEBFLOW_BREAKPOINTS: Record<string, string> = {
  'max-width: 991px': 'medium',
  'max-width: 767px': 'small',
  'max-width: 479px': 'tiny',
};

function mapMediaQueryToWebflow(condition: string): string | null {
  const normalized = condition.trim().replace(/\s+/g, ' ');
  return WEBFLOW_BREAKPOINTS[normalized] ?? null;
}

function parseDeclarations(block: string): string {
  const lines = block.split(';').map((l) => l.trim()).filter(Boolean);
  const result: string[] = [];

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = line.slice(0, colonIdx).trim();
    const val = line.slice(colonIdx + 1).trim();
    if (!prop || !val) continue;
    const normalized = normalizeStyleValue(prop, val);
    result.push(`${prop}: ${normalized};`);
  }

  return result.join(' ');
}

/** Split top-level CSS blocks (handles nested @rules) */
function splitTopLevelBlocks(css: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;

  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) {
        blocks.push(css.slice(start, i + 1).trim());
        start = i + 1;
      }
    }
  }

  const tail = css.slice(start).trim();
  if (tail) blocks.push(tail);

  return blocks.filter(Boolean);
}

/** Parse a list of CSS declarations from a simple selector block */
function extractSelectorAndBody(block: string): { selector: string; body: string } | null {
  const idx = block.indexOf('{');
  if (idx === -1) return null;
  const selector = block.slice(0, idx).trim();
  const body = block.slice(idx + 1, block.lastIndexOf('}')).trim();
  return { selector, body };
}

/**
 * Check if a selector is "complex" (cannot be represented natively in Webflow).
 * Complex = combinator, attribute selector, :not/:is/:where/:has, multi-selector
 */
function isComplexSelector(selector: string): boolean {
  return (
    /[>+~]/.test(selector) ||
    /\[/.test(selector) ||
    /:not\(|:is\(|:where\(|:has\(/.test(selector) ||
    selector.includes(',')
  );
}

/**
 * Extract class name(s) from a simple selector like `.btn`, `.btn.primary`, `.btn:hover`, `.btn::placeholder`
 * Returns null if the selector references element types or is complex.
 */
function extractClassesFromSelector(selector: string): {
  classes: string[];
  pseudo: string | null;
} | null {
  // Strip pseudo-class/element at end
  const pseudoMatch = selector.match(/(:{1,2}[\w-]+(?:\([^)]*\))?)$/);
  const pseudo = pseudoMatch ? pseudoMatch[1] : null;
  const base = pseudo ? selector.slice(0, selector.lastIndexOf(pseudo)) : selector;

  // Must consist only of class selectors (dots + identifiers)
  if (!/^(\.[a-zA-Z_-][a-zA-Z0-9_-]*)+$/.test(base.trim())) return null;

  const classes = base.trim().match(/\.[a-zA-Z_-][a-zA-Z0-9_-]*/g)?.map((c) => c.slice(1)) ?? [];
  if (classes.length === 0) return null;

  return { classes, pseudo };
}

export function parseCSS(cssString: string): {
  styles: WebflowStyle[];
  complexCSS: string;
  warnings: Warning[];
} {
  const warnings: Warning[] = [];
  let complexParts: string[] = [];

  // Remove @import font references and warn
  const fontImportMatches = cssString.match(/@import\s+[^;]+fonts[^;]+;/gi) ?? [];
  if (fontImportMatches.length > 0) {
    warnings.push({
      type: 'warning',
      title: 'Ссылки на шрифты удалены',
      message: 'Внешние @import шрифтов удалены из CSS',
      suggestion: 'Загрузите шрифты через Webflow Project Settings → Fonts',
    });
  }

  // Remove all @import and @font-face
  let cleaned = cssString
    .replace(/@import\s+[^;]+;/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .trim();

  // Map: className → WebflowStyle
  const styleMap = new Map<string, WebflowStyle>();

  // Map: comboKey ("base.combo") → style _id
  const comboIdMap = new Map<string, string>();

  function getOrCreateStyle(name: string): WebflowStyle {
    if (!styleMap.has(name)) {
      styleMap.set(name, {
        _id: generateId('s'),
        fake: false,
        type: 'class',
        name,
        namespace: '',
        styleLess: '',
      });
    }
    return styleMap.get(name)!;
  }

  const topBlocks = splitTopLevelBlocks(cleaned);

  for (const block of topBlocks) {
    // Handle @keyframes → complex
    if (/^@keyframes/i.test(block)) {
      complexParts.push(block);
      continue;
    }

    // Handle @media
    if (/^@media/i.test(block)) {
      const mediaMatch = block.match(/^@media\s+([^{]+)\{([\s\S]*)\}$/);
      if (!mediaMatch) continue;

      const mediaCondition = mediaMatch[1].trim();
      const innerCSS = mediaMatch[2].trim();
      const variantKey = mapMediaQueryToWebflow(mediaCondition);

      if (!variantKey) {
        // Non-webflow breakpoint → complex
        complexParts.push(block);
        continue;
      }

      // Process inner rules of supported media query
      const innerBlocks = splitTopLevelBlocks(innerCSS);
      for (const inner of innerBlocks) {
        const parsed = extractSelectorAndBody(inner);
        if (!parsed) continue;

        const { selector, body } = parsed;
        if (isComplexSelector(selector)) {
          complexParts.push(`@media ${mediaCondition} { ${selector} { ${body} } }`);
          continue;
        }

        const extracted = extractClassesFromSelector(selector);
        if (!extracted) {
          complexParts.push(`@media ${mediaCondition} { ${selector} { ${body} } }`);
          continue;
        }

        const { classes, pseudo } = extracted;
        const styleLess = parseDeclarations(body);
        if (!styleLess) continue;

        const varKey = pseudo ? (pseudo === ':hover' || pseudo === ':active' || pseudo === ':focus' || pseudo === '::placeholder' ? pseudo : variantKey) : variantKey;

        if (classes.length === 1) {
          const style = getOrCreateStyle(classes[0]);
          style.variants = style.variants ?? {};
          if (pseudo && !['medium', 'small', 'tiny'].includes(variantKey)) {
            const combinedKey = `${variantKey}_${pseudo}`;
            style.variants[combinedKey] = { styleLess };
          } else {
            style.variants[varKey] = { styleLess };
          }
        } else {
          // Combo in media
          const baseClass = classes[0];
          const comboClasses = classes.slice(1);
          const comboKey = classes.join('.');
          applyComboStyle(comboKey, baseClass, comboClasses, styleLess, varKey, pseudo);
        }
      }
      continue;
    }

    // Regular rule
    const parsed = extractSelectorAndBody(block);
    if (!parsed) continue;

    const { selector, body } = parsed;

    if (isComplexSelector(selector)) {
      complexParts.push(block);
      continue;
    }

    // Handle pseudo in selector without media
    const extracted = extractClassesFromSelector(selector);
    if (!extracted) {
      complexParts.push(block);
      continue;
    }

    const { classes, pseudo } = extracted;
    const styleLess = parseDeclarations(body);
    if (!styleLess) continue;

    if (classes.length === 1) {
      const style = getOrCreateStyle(classes[0]);
      if (pseudo) {
        style.variants = style.variants ?? {};
        style.variants[pseudo] = { styleLess };
      } else {
        style.styleLess = (style.styleLess ?? '') + styleLess;
      }
    } else {
      const baseClass = classes[0];
      const comboClasses = classes.slice(1);
      const comboKey = classes.join('.');
      applyComboStyle(comboKey, baseClass, comboClasses, styleLess, null, pseudo);
    }
  }

  function applyComboStyle(
    comboKey: string,
    baseClass: string,
    comboClasses: string[],
    styleLess: string,
    variantKey: string | null,
    pseudo: string | null,
  ) {
    const baseStyle = getOrCreateStyle(baseClass);

    // Build chain: base → combo1 → combo2 → ...
    let parentId = baseStyle._id;
    let currentKey = baseClass;

    for (let i = 0; i < comboClasses.length; i++) {
      const cls = comboClasses[i];
      currentKey = `${currentKey}.${cls}`;

      if (!comboIdMap.has(currentKey)) {
        const id = generateId('s');
        comboIdMap.set(currentKey, id);
        const comboStyle: WebflowStyle = {
          _id: id,
          fake: false,
          type: 'class',
          name: cls,
          namespace: '',
          comb: parentId,
          styleLess: '',
        };
        styleMap.set(currentKey, comboStyle);

        // Add as child of parent
        const parentStyle = [...styleMap.values()].find((s) => s._id === parentId)!;
        parentStyle.children = parentStyle.children ?? [];
        if (!parentStyle.children.includes(id)) parentStyle.children.push(id);
      }

      parentId = comboIdMap.get(currentKey)!;
    }

    // Apply styles to the deepest combo
    const leafStyle = styleMap.get(currentKey)!;
    if (variantKey) {
      leafStyle.variants = leafStyle.variants ?? {};
      const vk = pseudo ? `${variantKey}_${pseudo}` : variantKey;
      leafStyle.variants[vk] = { styleLess };
    } else if (pseudo) {
      leafStyle.variants = leafStyle.variants ?? {};
      leafStyle.variants[pseudo] = { styleLess };
    } else {
      leafStyle.styleLess = (leafStyle.styleLess ?? '') + styleLess;
    }
  }

  const styles = [...styleMap.values()];

  return {
    styles,
    complexCSS: complexParts.join('\n\n'),
    warnings,
  };
}
