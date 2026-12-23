import React, { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";

const languageIds = {
  Python: "python",
  Java: "java",
  C: "c",
  "C++": "cpp",
  "C#": "csharp",
  JavaScript: "javascript",
  TypeScript: "typescript",
  Go: "go",
  Rust: "rust",
  Swift: "swift",
  Kotlin: "kotlin",
  PHP: "php",
  Ruby: "ruby",
  Assembly: "asm",
  HTML: "html",
  CSS: "css",
  XML: "xml",
  JSON: "json",
  YAML: "yaml",
  Markdown: "markdown",
  SQL: "sql"
};

const themes = {
  "coderun-dracula": {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: { "editor.background": "#282a36", "editor.foreground": "#f8f8f2" }
  },
  "coderun-monokai": {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: { "editor.background": "#272822", "editor.foreground": "#e6db74" }
  }
};

export default function CodeEditor({ file, shadowEditor, onChange, onMount, onSelectionChange, onPaste }) {
  const editorRef = useRef(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !file) return;
    const selectionStart = Math.min(shadowEditor.selectionStart, file.content.length);
    const selectionEnd = Math.min(shadowEditor.selectionEnd, file.content.length);
    const model = editor.getModel();
    if (!model) return;
    editor.setSelection({
      startLineNumber: model.getPositionAt(selectionStart).lineNumber,
      startColumn: model.getPositionAt(selectionStart).column,
      endLineNumber: model.getPositionAt(selectionEnd).lineNumber,
      endColumn: model.getPositionAt(selectionEnd).column
    });
  }, [file?.name]);

  return (
    <Editor
      height="100%"
      path={file?.name || "untitled.js"}
      language={languageIds[file?.language] || "plaintext"}
      value={file?.content || ""}
      theme="vs-dark"
      options={{
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        lineHeight: 21,
        tabSize: 2,
        scrollBeyondLastLine: false,
        wordWrap: "off",
        renderLineHighlight: "line",
        padding: { top: 14 },
        quickSuggestions: true,
        suggestOnTriggerCharacters: true,
        bracketPairColorization: { enabled: true },
        autoClosingBrackets: "never",
        autoClosingQuotes: "never",
        autoIndent: "none"
      }}
      onMount={(editor, monaco) => {
        editorRef.current = editor;
        Object.entries(themes).forEach(([name, theme]) => monaco.editor.defineTheme(name, theme));
        onMount(editor, monaco);
        editor.onDidChangeCursorSelection(() => {
          const model = editor.getModel();
          const selection = editor.getSelection();
          if (model && selection) {
            onSelectionChange(
              model.getOffsetAt(selection.getStartPosition()),
              model.getOffsetAt(selection.getEndPosition())
            );
          }
        });
        editor.onDidPaste(() => onPaste?.(editor.getValue()));
      }}
      onChange={value => onChange(value ?? "")}
    />
  );
}
