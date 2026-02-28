'use client';

import dynamic from 'next/dynamic';
import { Extension } from '@codemirror/state';

const CodeMirror = dynamic(() => import('@uiw/react-codemirror'), { ssr: false });

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  extensions: Extension[];
  placeholder?: string;
  height?: string;
}

export function CodeEditor({
  value,
  onChange,
  extensions,
  placeholder,
  height = '100%',
}: CodeEditorProps) {
  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme="dark"
      height={height}
      placeholder={placeholder}
      style={{ height: '100%', fontSize: '13px' }}
      basicSetup={{
        lineNumbers: true,
        foldGutter: true,
        highlightActiveLine: true,
        autocompletion: true,
      }}
    />
  );
}
