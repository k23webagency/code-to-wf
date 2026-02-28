export interface WebflowNode {
  _id: string;
  type?: string;
  tag?: string;
  classes: string[];
  children: string[];
  data?: {
    text?: boolean;
    tag?: string;
    attr?: Record<string, string>;
    xattr?: Array<{ name: string; value: string }>;
    embed?: {
      type: string;
      meta: { html: string; script: boolean };
    };
  };
  text?: string;
  v?: string;
  listStyleType?: string;
}

export interface WebflowStyle {
  _id: string;
  fake: false;
  type: 'class';
  name: string;
  namespace: string;
  comb?: string;
  styleLess?: string;
  variants?: {
    [key: string]: {
      styleLess: string;
    };
  };
  children?: string[];
}

export interface ConversionResult {
  data: {
    type: '@webflow/XscpData';
    payload: {
      nodes: WebflowNode[];
      styles: WebflowStyle[];
      assets: unknown[];
      ix1: unknown[];
      ix2: {
        interactions: unknown[];
        events: unknown[];
      };
    };
  };
  warnings: Warning[];
  success?: boolean;
}

export interface Warning {
  type: 'warning' | 'info' | 'error';
  title: string;
  message: string;
  details?: string;
  suggestion?: string;
}
