import { generateId, getElementClassName } from './utils';
import { convertSvgElement } from './svg-converter';
import type { WebflowNode, Warning } from './types';

const SEMANTIC_TAGS = new Set([
  'header', 'footer', 'nav', 'main', 'aside', 'article', 'section',
]);

const INLINE_TAGS: Record<string, string> = {
  span: 'Wrapper',
  a: 'Link',
  strong: 'Strong',
  b: 'Strong',
  em: 'Emphasized',
  i: 'Emphasized',
  code: 'InlineCode',
  u: 'Underlined',
  s: 'Wrapper',
  del: 'Wrapper',
  ins: 'Wrapper',
  abbr: 'Wrapper',
  mark: 'Wrapper',
  small: 'Wrapper',
  sub: 'Wrapper',
  sup: 'Wrapper',
};

const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const MEDIA_TAGS = new Set(['video', 'audio', 'iframe', 'canvas', 'picture', 'source', 'track']);

const INTERACTIVE_TAGS = new Set(['details', 'summary', 'dialog', 'menu']);

function requiresData(type: string): boolean {
  const noData = new Set([
    'Wrapper', 'Strong', 'Emphasized', 'InlineCode', 'Underlined', 'Link',
  ]);
  return !noData.has(type);
}

function createTextNode(text: string): WebflowNode {
  return {
    _id: generateId(),
    text,
    classes: [],
    children: [],
  };
}

function createParagraphNode(textContent: string, allNodes: WebflowNode[]): WebflowNode {
  const textNode = createTextNode(textContent);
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
  return para;
}

function wrapInDiv(childIds: string[], allNodes: WebflowNode[]): WebflowNode {
  const wrapper: WebflowNode = {
    _id: generateId(),
    type: 'Block',
    tag: 'div',
    classes: [],
    children: childIds,
    data: { text: true, tag: 'div' },
  };
  allNodes.push(wrapper);
  return wrapper;
}

function extractAttributes(element: Element): Record<string, string> {
  const attrs: Record<string, string> = {};
  Array.from(element.attributes).forEach((attr) => {
    if (attr.name !== 'class' && attr.name !== 'style') {
      attrs[attr.name] = attr.value;
    }
  });
  return attrs;
}

function extractXattr(element: Element): Array<{ name: string; value: string }> {
  const xattr: Array<{ name: string; value: string }> = [];
  const eventAttrs = Array.from(element.attributes).filter((a) =>
    a.name.startsWith('on'),
  );
  eventAttrs.forEach((a) => xattr.push({ name: a.name, value: a.value }));
  return xattr;
}

export function parseElement(
  element: Element,
  warnings: Warning[],
  allNodes: WebflowNode[],
): WebflowNode {
  const tagName = element.tagName.toLowerCase();

  // SVG
  if (tagName === 'svg') {
    return convertSvgElement(element, warnings, allNodes);
  }

  // Media → HTML embed
  if (MEDIA_TAGS.has(tagName)) {
    warnings.push({
      type: 'warning',
      title: `Медиа элемент <${tagName}>`,
      message: `Элемент <${tagName}> конвертирован в HTML Embed`,
      suggestion: 'Проверьте работу медиа в Webflow',
    });

    const html = element.outerHTML;
    const embedNode: WebflowNode = {
      _id: generateId(),
      type: 'HtmlEmbed',
      tag: 'div',
      classes: [],
      children: [],
      v: html,
      data: {
        embed: {
          type: 'html',
          meta: { html, script: false },
        },
        text: false,
        tag: 'div',
        attr: {},
        xattr: [],
      },
    };
    allNodes.push(embedNode);
    return embedNode;
  }

  // Interactive elements warning
  if (INTERACTIVE_TAGS.has(tagName)) {
    warnings.push({
      type: 'warning',
      title: `Интерактивный элемент <${tagName}>`,
      message: `Элемент <${tagName}> конвертирован в div`,
      suggestion: 'Добавьте интерактивность через Custom Code',
    });
  }

  // Semantic tags info
  if (SEMANTIC_TAGS.has(tagName)) {
    warnings.push({
      type: 'info',
      title: `Семантический тег <${tagName}>`,
      message: `Тег <${tagName}> сохранён с оригинальной семантикой`,
    });
  }

  // Determine Webflow type
  let type: string;
  if (INLINE_TAGS[tagName]) {
    type = INLINE_TAGS[tagName];
  } else if (tagName === 'img') {
    type = 'Image';
  } else if (tagName === 'ul') {
    type = 'List';
  } else if (tagName === 'ol') {
    type = 'List';
  } else if (tagName === 'li') {
    type = 'ListItem';
  } else if (tagName === 'p') {
    type = 'Paragraph';
  } else if (HEADING_TAGS.has(tagName)) {
    type = 'Heading';
  } else if (tagName === 'form') {
    type = 'Form';
  } else if (tagName === 'button') {
    type = 'FormButton';
  } else if (tagName === 'input') {
    const inputType = element.getAttribute('type') ?? 'text';
    if (inputType === 'checkbox') type = 'FormCheckboxInput';
    else if (inputType === 'radio') type = 'FormCheckboxInput';
    else if (inputType === 'submit' || inputType === 'button') type = 'FormButton';
    else type = 'FormTextInput';
  } else if (tagName === 'textarea') {
    type = 'FormTextarea';
  } else if (tagName === 'select') {
    type = 'FormSelect';
  } else if (tagName === 'label') {
    type = 'FormInlineLabel';
  } else if (tagName === 'section') {
    type = 'Section';
  } else {
    type = 'Block';
  }

  const className = getElementClassName(element);
  const classes = className
    ? className.split(/\s+/).map((c) => c.trim()).filter(Boolean)
    : [];

  const xattr = extractXattr(element);
  if (xattr.length > 0) {
    warnings.push({
      type: 'warning',
      title: 'Inline события могут не работать',
      message: `Найдены inline события: ${xattr.map((x) => x.name).join(', ')}`,
      suggestion: 'Используйте addEventListener() в Custom Code',
    });
  }

  const node: WebflowNode = {
    _id: generateId(),
    type,
    tag: tagName,
    classes,
    children: [],
    ...(tagName === 'ul' ? { listStyleType: 'disc' } : {}),
    ...(tagName === 'ol' ? { listStyleType: 'decimal' } : {}),
  };

  const attrs = extractAttributes(element);

  if (requiresData(type)) {
    node.data = {
      text: true,
      tag: tagName,
      attr: Object.keys(attrs).length > 0 ? attrs : undefined,
      xattr: xattr.length > 0 ? xattr : undefined,
    };
  } else {
    // Inline: store attrs
    if (Object.keys(attrs).length > 0) {
      node.data = { attr: attrs, xattr: xattr.length > 0 ? xattr : undefined };
    }
  }

  allNodes.push(node);

  // Handle list items: wrap children in a div
  if (tagName === 'li') {
    const innerIds: string[] = [];

    Array.from(element.childNodes).forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const childNode = parseElement(child as Element, warnings, allNodes);
        innerIds.push(childNode._id);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent?.trim() ?? '';
        if (text) {
          const textNode = createTextNode(text);
          allNodes.push(textNode);
          innerIds.push(textNode._id);
        }
      }
    });

    if (innerIds.length > 0) {
      const wrapper = wrapInDiv(innerIds, allNodes);
      node.children = [wrapper._id];
    }

  } else {
    // Regular children
    Array.from(element.childNodes).forEach((child) => {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const childNode = parseElement(child as Element, warnings, allNodes);
        node.children.push(childNode._id);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? '';
        // Keep whitespace-only text nodes only if they're between inline elements
        if (text.trim()) {
          const textNode = createTextNode(text);
          allNodes.push(textNode);
          node.children.push(textNode._id);
        }
      }
    });
  }

  return node;
}

export function extractUsedClasses(nodes: WebflowNode[]): Set<string> {
  const classes = new Set<string>();
  for (const node of nodes) {
    for (const cls of node.classes) {
      classes.add(cls);
    }
  }
  return classes;
}
