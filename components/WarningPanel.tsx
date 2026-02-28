'use client';

import type { Warning } from '@/lib/converter';

const ICONS: Record<Warning['type'], string> = {
  info: 'ℹ️',
  warning: '⚠️',
  error: '❌',
};

const COLORS: Record<Warning['type'], string> = {
  info: 'border-blue-500/30 bg-blue-500/10 text-blue-200',
  warning: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-200',
  error: 'border-red-500/30 bg-red-500/10 text-red-200',
};

interface WarningPanelProps {
  warnings: Warning[];
}

export function WarningPanel({ warnings }: WarningPanelProps) {
  if (warnings.length === 0) return null;

  return (
    <div className="flex flex-col gap-2 p-3 overflow-y-auto">
      <p className="text-xs text-gray-400 uppercase tracking-wider font-medium mb-1">
        Предупреждения ({warnings.length})
      </p>
      {warnings.map((w, i) => (
        <div
          key={i}
          className={`rounded-lg border p-3 text-sm ${COLORS[w.type]}`}
        >
          <div className="flex items-start gap-2">
            <span className="text-base leading-none mt-0.5">{ICONS[w.type]}</span>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm">{w.title}</p>
              {w.message && (
                <p className="text-xs opacity-80 mt-0.5">{w.message}</p>
              )}
              {w.details && (
                <pre className="text-xs opacity-70 mt-1 whitespace-pre-wrap font-mono">
                  {w.details}
                </pre>
              )}
              {w.suggestion && (
                <p className="text-xs opacity-60 mt-1 italic">{w.suggestion}</p>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
