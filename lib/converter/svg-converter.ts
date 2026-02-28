import { generateId } from './utils';
import type { WebflowNode, Warning } from './types';

export function convertSvgElement(
  svgElement: Element,
  warnings: Warning[],
  allNodes: WebflowNode[],
): WebflowNode {
  const tagName = svgElement.tagName.toLowerCase();

  const className =
    svgElement instanceof SVGElement
      ? svgElement.className.baseVal
      : svgElement.getAttribute('class') ?? '';

  const classes = className
    ? className
        .split(/\s+/)
        .map((c: string) => c.trim())
        .filter(Boolean)
    : [];

  const attributes: Record<string, string> = {};
  Array.from(svgElement.attributes).forEach((attr) => {
    if (attr.name !== 'class') {
      attributes[attr.name] = attr.value;
    }
  });

  const node: WebflowNode = {
    _id: generateId(),
    type: tagName === 'svg' ? 'Svg' : 'Block',
    tag: tagName,
    classes,
    children: [],
    data: {
      text: false,
      tag: tagName,
      attr: attributes,
      xattr: [],
    },
  };

  allNodes.push(node);

  Array.from(svgElement.children).forEach((child) => {
    const childNode = convertSvgElement(child, warnings, allNodes);
    node.children.push(childNode._id);
  });

  return node;
}
