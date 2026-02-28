import type { Warning } from './types';

export function generateId(prefix = 'e'): string {
  const hex = Math.floor(Math.random() * 0xffffffff)
    .toString(16)
    .padStart(8, '0');
  return `${prefix}${hex}`;
}

export function getElementClassName(element: Element): string {
  if (element instanceof SVGElement) {
    return element.className.baseVal || '';
  }
  return (element as HTMLElement).className || '';
}

const COLOR_NAMES: Record<string, string> = {
  black: 'rgb(0, 0, 0)',
  white: 'rgb(255, 255, 255)',
  red: 'rgb(255, 0, 0)',
  green: 'rgb(0, 128, 0)',
  blue: 'rgb(0, 0, 255)',
  yellow: 'rgb(255, 255, 0)',
  orange: 'rgb(255, 165, 0)',
  purple: 'rgb(128, 0, 128)',
  pink: 'rgb(255, 192, 203)',
  gray: 'rgb(128, 128, 128)',
  grey: 'rgb(128, 128, 128)',
  darkblue: 'rgb(0, 0, 139)',
  darkgreen: 'rgb(0, 100, 0)',
  darkred: 'rgb(139, 0, 0)',
  navy: 'rgb(0, 0, 128)',
  teal: 'rgb(0, 128, 128)',
  cyan: 'rgb(0, 255, 255)',
  magenta: 'rgb(255, 0, 255)',
  lime: 'rgb(0, 255, 0)',
  maroon: 'rgb(128, 0, 0)',
  olive: 'rgb(128, 128, 0)',
  silver: 'rgb(192, 192, 192)',
  aqua: 'rgb(0, 255, 255)',
  fuchsia: 'rgb(255, 0, 255)',
  coral: 'rgb(255, 127, 80)',
  salmon: 'rgb(250, 128, 114)',
  gold: 'rgb(255, 215, 0)',
  indigo: 'rgb(75, 0, 130)',
  violet: 'rgb(238, 130, 238)',
  transparent: 'transparent',
};

export function normalizeStyleValue(prop: string, value: string): string {
  const colorProps = [
    'color',
    'background',
    'background-color',
    'border-color',
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
    'outline-color',
    'text-decoration-color',
    'fill',
    'stroke',
  ];

  if (colorProps.includes(prop.toLowerCase())) {
    const lower = value.trim().toLowerCase();
    if (COLOR_NAMES[lower]) return COLOR_NAMES[lower];
  }

  return value;
}

export function groupWarnings(warnings: Warning[]): Warning[] {
  const semanticTags: string[] = [];
  const inlineElements: string[] = [];
  const mediaElements: string[] = [];
  const interactiveElements: string[] = [];
  const fontLinks: string[] = [];
  const other: Warning[] = [];

  for (const w of warnings) {
    if (w.title.startsWith('Семантический тег')) {
      const match = w.title.match(/<(\w+)>/);
      if (match) semanticTags.push(match[1]);
    } else if (w.title.startsWith('Специальный inline')) {
      const match = w.title.match(/<(\w+)>/);
      if (match) inlineElements.push(match[1]);
    } else if (w.title.startsWith('Медиа элемент')) {
      const match = w.title.match(/<(\w+)>/);
      if (match) mediaElements.push(match[1]);
    } else if (w.title.startsWith('Интерактивный элемент')) {
      const match = w.title.match(/<(\w+)>/);
      if (match) interactiveElements.push(match[1]);
    } else if (w.title.includes('шрифт')) {
      fontLinks.push(w.title);
    } else {
      other.push(w);
    }
  }

  const result: Warning[] = [...other];

  if (semanticTags.length > 0) {
    const unique = [...new Set(semanticTags)];
    result.push({
      type: 'info',
      title:
        unique.length === 1
          ? `Семантический тег <${unique[0]}>`
          : `Семантические теги (${unique.length})`,
      message: 'Следующие семантические теги были сохранены',
      details: unique.map((t) => `• ${t}`).join('\n'),
    });
  }

  if (inlineElements.length > 0) {
    const unique = [...new Set(inlineElements)];
    result.push({
      type: 'info',
      title: `Специальные inline элементы (${unique.length})`,
      message: 'Следующие элементы были конвертированы',
      details: unique.map((t) => `• ${t}`).join('\n'),
    });
  }

  if (mediaElements.length > 0) {
    const unique = [...new Set(mediaElements)];
    result.push({
      type: 'warning',
      title: `Медиа элементы (${unique.length})`,
      message: 'Медиа элементы конвертированы в embed',
      details: unique.map((t) => `• ${t}`).join('\n'),
    });
  }

  if (interactiveElements.length > 0) {
    const unique = [...new Set(interactiveElements)];
    result.push({
      type: 'warning',
      title: `Интерактивные элементы (${unique.length})`,
      message: 'Интерактивные элементы требуют проверки',
      details: unique.map((t) => `• ${t}`).join('\n'),
    });
  }

  if (fontLinks.length > 0) {
    result.push({
      type: 'warning',
      title: 'Ссылки на шрифты удалены',
      message: 'Внешние шрифты были удалены из кода',
      suggestion:
        'Загрузите шрифты через Webflow Project Settings → Fonts',
    });
  }

  return result;
}
