'use client';

import { useState, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { WarningPanel } from './WarningPanel';
import type { ConversionResult } from '@/lib/converter';

const CodeEditor = dynamic(
  () => import('./CodeEditor').then((m) => m.CodeEditor),
  { ssr: false },
);

type TabId = 'html' | 'css' | 'js';

const TABS: { id: TabId; label: string }[] = [
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'js', label: 'JS' },
];

const HTML_PLACEHOLDER = `<div class="card">
  <h2 class="card__title">Hello Webflow</h2>
  <p class="card__text">Вставьте ваш HTML сюда</p>
</div>`;

const CSS_PLACEHOLDER = `.card {
  padding: 24px;
  background: white;
  border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}

.card__title {
  font-size: 24px;
  font-weight: 700;
  color: #1a1a1a;
}

.card__text {
  color: #666;
  margin-top: 8px;
}`;

const JS_PLACEHOLDER = `// Вставьте ваш JavaScript сюда
document.querySelector('.card').addEventListener('click', () => {
  console.log('clicked');
});`;

type CopyState = 'idle' | 'copied' | 'error';

export function Converter() {
  const [htmlCode, setHtmlCode] = useState('');
  const [cssCode, setCssCode] = useState('');
  const [jsCode, setJsCode] = useState('');
  const [activeTab, setActiveTab] = useState<TabId>('html');
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [isConverting, setIsConverting] = useState(false);

  const htmlExtensions = useMemo(() => [html(), oneDark], []);
  const cssExtensions = useMemo(() => [css(), oneDark], []);
  const jsExtensions = useMemo(() => [javascript(), oneDark], []);

  const handleConvert = useCallback(async () => {
    setIsConverting(true);
    try {
      const { convertToWebflow } = await import('@/lib/converter');
      const res = convertToWebflow(htmlCode, cssCode, jsCode);
      setResult(res);
    } catch (err) {
      console.error('Conversion error:', err);
      setResult({
        data: {
          type: '@webflow/XscpData',
          payload: { nodes: [], styles: [], assets: [], ix1: [], ix2: { interactions: [], events: [] } },
        },
        warnings: [
          {
            type: 'error',
            title: 'Ошибка конвертации',
            message: err instanceof Error ? err.message : String(err),
          },
        ],
        success: false,
      });
    } finally {
      setIsConverting(false);
    }
  }, [htmlCode, cssCode, jsCode]);

  const handleCopy = useCallback(async () => {
    if (!result) return;
    const json = JSON.stringify(result.data);
    try {
      await navigator.clipboard.writeText(json);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 2000);
    }
  }, [result]);

  const currentExtensions =
    activeTab === 'html' ? htmlExtensions : activeTab === 'css' ? cssExtensions : jsExtensions;
  const currentValue =
    activeTab === 'html' ? htmlCode : activeTab === 'css' ? cssCode : jsCode;
  const currentOnChange =
    activeTab === 'html' ? setHtmlCode : activeTab === 'css' ? setCssCode : setJsCode;
  const currentPlaceholder =
    activeTab === 'html'
      ? HTML_PLACEHOLDER
      : activeTab === 'css'
      ? CSS_PLACEHOLDER
      : JS_PLACEHOLDER;

  const hasInput = htmlCode.trim() || cssCode.trim() || jsCode.trim();
  const hasResult = result !== null;

  const nodesCount = result?.data.payload.nodes.length ?? 0;
  const stylesCount = result?.data.payload.styles.length ?? 0;
  const warningCount = result?.warnings.length ?? 0;

  const copyLabel =
    copyState === 'copied'
      ? '✓ Скопировано!'
      : copyState === 'error'
      ? '✗ Ошибка'
      : 'Скопировать для Webflow';

  return (
    <div className="flex flex-col h-screen bg-[#0d0d0d] text-white overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#4353FF] to-[#00C6FF] flex items-center justify-center text-xs font-bold">
            W
          </div>
          <span className="font-semibold text-sm tracking-tight">Webflow Code Converter</span>
          <span className="text-xs text-gray-500 hidden sm:block">
            Конвертируй HTML/CSS/JS для вставки в Webflow
          </span>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Code editors */}
        <div className="flex flex-col w-1/2 border-r border-white/10 overflow-hidden">
          {/* Tabs */}
          <div className="flex items-center gap-1 px-4 pt-3 pb-0 shrink-0 border-b border-white/10">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-sm font-medium rounded-t-md transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white/10 text-white border-b-2 border-[#4353FF]'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            ))}
            <div className="ml-auto mb-1">
              <button
                onClick={handleConvert}
                disabled={!hasInput || isConverting}
                className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-all ${
                  hasInput && !isConverting
                    ? 'bg-[#4353FF] hover:bg-[#3344ee] text-white cursor-pointer'
                    : 'bg-white/10 text-gray-500 cursor-not-allowed'
                }`}
              >
                {isConverting ? 'Конвертирую...' : 'Конвертировать →'}
              </button>
            </div>
          </div>

          {/* Editor area */}
          <div className="flex-1 overflow-hidden">
            <CodeEditor
              value={currentValue}
              onChange={currentOnChange}
              extensions={currentExtensions}
              placeholder={currentPlaceholder}
              height="100%"
            />
          </div>
        </div>

        {/* Right: Output */}
        <div className="flex flex-col w-1/2 overflow-hidden">
          {!hasResult ? (
            <div className="flex flex-1 items-center justify-center text-center p-8">
              <div>
                <div className="text-4xl mb-4">⚡</div>
                <p className="text-gray-400 text-sm">
                  Введите HTML/CSS/JS слева и нажмите <br />
                  <span className="text-white font-medium">Конвертировать</span>
                </p>
                <p className="text-gray-600 text-xs mt-3">
                  Результат можно будет вставить в Webflow через Ctrl+V
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full overflow-hidden">
              {/* Stats + copy button */}
              <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 shrink-0">
                <div className="flex gap-4 text-xs text-gray-400">
                  <span>
                    <span className="text-white font-medium">{nodesCount}</span> нод
                  </span>
                  <span>
                    <span className="text-white font-medium">{stylesCount}</span> стилей
                  </span>
                  {warningCount > 0 && (
                    <span className="text-yellow-400">
                      <span className="font-medium">{warningCount}</span> предупреждений
                    </span>
                  )}
                </div>
                <button
                  onClick={handleCopy}
                  className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-all ${
                    copyState === 'copied'
                      ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                      : copyState === 'error'
                      ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                      : 'bg-[#4353FF] hover:bg-[#3344ee] text-white'
                  }`}
                >
                  {copyLabel}
                </button>
              </div>

              {/* Warnings */}
              {result.warnings.length > 0 && (
                <div className="shrink-0 max-h-56 overflow-y-auto border-b border-white/10">
                  <WarningPanel warnings={result.warnings} />
                </div>
              )}

              {/* JSON preview */}
              <div className="flex-1 overflow-auto p-4">
                <p className="text-xs text-gray-500 mb-2 uppercase tracking-wider">
                  Webflow Clipboard JSON
                </p>
                <pre className="text-xs text-gray-300 font-mono whitespace-pre-wrap break-all leading-relaxed">
                  {JSON.stringify(result.data, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer hint */}
      <div className="shrink-0 px-6 py-2 border-t border-white/10 text-xs text-gray-600 flex items-center gap-4">
        <span>Скопируй JSON → открой Webflow → Ctrl+V (Windows) / Cmd+V (Mac)</span>
      </div>
    </div>
  );
}
