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

const builtInCompletions = {
  javascript: [
    ["console.log", "console.log(${1:value});", "Yazdır", ["console"]],
    ["function", "function ${1:name}(${2:args}) {\n  ${0}\n}", "Fonksiyon"],
    ["const", "const ${1:name} = ${2:value};", "Sabit değişken"],
    ["let", "let ${1:name} = ${2:value};", "Değişken"],
    ["if", "if (${1:condition}) {\n  ${0}\n}", "Koşul"],
    ["for", "for (let ${1:i} = 0; ${1:i} < ${2:count}; ${1:i}++) {\n  ${0}\n}", "Döngü"],
    ["arrow", "(${1:args}) => {\n  ${0}\n}", "Arrow function", ["arrow", "=>"]],
    ["try", "try {\n  ${1:// code}\n} catch (error) {\n  console.error(error);\n}", "Hata yakalama"],
    ["import", "import ${1:name} from '${2:module}';", "Import"]
  ],
  typescript: [
    ["console.log", "console.log(${1:value});", "Yazdır", ["console"]],
    ["function", "function ${1:name}(${2:value}: ${3:type}): ${4:void} {\n  ${0}\n}", "Fonksiyon"],
    ["interface", "interface ${1:Name} {\n  ${2:property}: ${3:string};\n}", "Interface"],
    ["const", "const ${1:name} = ${2:value};", "Sabit değişken"],
    ["if", "if (${1:condition}) {\n  ${0}\n}", "Koşul"],
    ["for", "for (let ${1:i} = 0; ${1:i} < ${2:count}; ${1:i}++) {\n  ${0}\n}", "Döngü"],
    ["type", "type ${1:Name} = ${2:string};", "Type alias"]
  ],
  python: [
    ["print", "print(${1:value})", "Yazdır"],
    ["def", "def ${1:name}(${2:args}):\n    ${0}pass", "Fonksiyon"],
    ["class", "class ${1:Name}:\n    def __init__(self):\n        ${0}pass", "Sınıf"],
    ["if", "if ${1:condition}:\n    ${0}pass", "Koşul"],
    ["for", "for ${1:item} in ${2:items}:\n    ${0}pass", "Döngü"],
    ["while", "while ${1:condition}:\n    ${0}pass", "While döngüsü"],
    ["import", "import ${1:module}", "Import"],
    ["try", "try:\n    ${1:pass}\nexcept ${2:Exception} as error:\n    ${0}print(error)", "Hata yakalama"]
  ],
  c: [
    ["printf", "printf(\"%s\\n\", ${1:value});", "Yazdır"],
    ["main", "#include <stdio.h>\n\nint main(void) {\n  ${0}return 0;\n}", "C başlangıç şablonu"],
    ["for", "for (int ${1:i} = 0; ${1:i} < ${2:count}; ${1:i}++) {\n  ${0}\n}", "Döngü"],
    ["if", "if (${1:condition}) {\n  ${0}\n}", "Koşul"]
  ],
  cpp: [
    ["cout", "std::cout << ${1:value} << std::endl;", "Yazdır"],
    ["main", "#include <iostream>\n\nint main() {\n  ${0}return 0;\n}", "C++ başlangıç şablonu"],
    ["for", "for (int ${1:i} = 0; ${1:i} < ${2:count}; ${1:i}++) {\n  ${0}\n}", "Döngü"],
    ["class", "class ${1:Name} {\npublic:\n  ${0}\n};", "Sınıf"]
  ],
  csharp: [
    ["Console.WriteLine", "Console.WriteLine(${1:value});", "Yazdır", ["console"]],
    ["class", "class ${1:Name}\n{\n  ${0}\n}", "Sınıf"],
    ["Main", "static void Main(string[] args)\n{\n  ${0}\n}", "Program giriş noktası"],
    ["foreach", "foreach (var ${1:item} in ${2:items})\n{\n  ${0}\n}", "Döngü"]
  ],
  java: [
    ["System.out.println", "System.out.println(${1:value});", "Yazdır", ["system"]],
    ["main", "public static void main(String[] args) {\n  ${0}\n}", "Program giriş noktası"],
    ["class", "public class ${1:Name} {\n  ${0}\n}", "Sınıf"],
    ["for", "for (int ${1:i} = 0; ${1:i} < ${2:count}; ${1:i}++) {\n  ${0}\n}", "Döngü"]
  ],
  go: [
    ["fmt.Println", "fmt.Println(${1:value})", "Yazdır", ["fmt"]],
    ["main", "package main\n\nfunc main() {\n  ${0}\n}", "Go başlangıç şablonu"],
    ["func", "func ${1:name}(${2:args}) ${3:error} {\n  ${0}\n}", "Fonksiyon"],
    ["for", "for ${1:i} := 0; ${1:i} < ${2:count}; ${1:i}++ {\n  ${0}\n}", "Döngü"]
  ],
  rust: [
    ["println!", "println!(\"{}\", ${1:value});", "Yazdır", ["println"]],
    ["main", "fn main() {\n  ${0}\n}", "Rust başlangıç şablonu"],
    ["fn", "fn ${1:name}(${2:args}) -> ${3:()} {\n  ${0}\n}", "Fonksiyon"],
    ["for", "for ${1:item} in ${2:items} {\n  ${0}\n}", "Döngü"]
  ],
  php: [
    ["echo", "echo \\$${1:value};", "Yazdır"],
    ["function", "function ${1:name}(\\$${2:args}) {\n  ${0}\n}", "Fonksiyon"],
    ["foreach", "foreach (\\$${1:items} as \\$${2:item}) {\n  ${0}\n}", "Döngü"],
    ["php", "<?php\n\n${0}\n", "PHP başlangıç şablonu"]
  ],
  ruby: [
    ["puts", "puts ${1:value}", "Yazdır"],
    ["def", "def ${1:name}(${2:args})\n  ${0}\nend", "Fonksiyon"],
    ["class", "class ${1:Name}\n  ${0}\nend", "Sınıf"],
    ["each", "${1:items}.each do |${2:item}|\n  ${0}\nend", "Döngü"]
  ],
  html: [
    ["html:5", "<!doctype html>\n<html lang=\"${1:tr}\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n  <title>${2:Başlık}</title>\n</head>\n<body>\n  ${0}\n</body>\n</html>", "HTML başlangıç şablonu", ["html"]],
    ["div", "<div class=\"${1:container}\">\n  ${0}\n</div>", "Div"],
    ["button", "<button type=\"button\">${1:Buton}</button>", "Button"],
    ["script", "<script>\n  ${0}\n</script>", "Script"]
  ],
  css: [
    ["display:flex", "display: flex;\n  align-items: center;\n  justify-content: ${1:center};", "Flex yerleşimi", ["display"]],
    ["box-sizing", "*, *::before, *::after {\n  box-sizing: border-box;\n}", "Box sizing"],
    ["media", "@media (max-width: ${1:768px}) {\n  ${0}\n}", "Media query"],
    ["color", "color: ${1:#000};", "Metin rengi"]
  ],
  sql: [
    ["SELECT", "SELECT ${1:*}\nFROM ${2:table}\nWHERE ${3:condition};", "SELECT sorgusu"],
    ["CREATE TABLE", "CREATE TABLE ${1:table} (\n  ${2:id} INTEGER PRIMARY KEY\n);", "Tablo oluştur"],
    ["INSERT INTO", "INSERT INTO ${1:table} (${2:column})\nVALUES (${3:value});", "Kayıt ekle"]
  ],
  json: [
    ["object", "{\n  \"${1:key}\": \"${2:value}\"\n}", "JSON nesnesi"]
  ],
  yaml: [
    ["key", "${1:key}: ${2:value}", "YAML alanı"]
  ]
};

const registeredCompletionProviders = new WeakSet();

function registerBuiltInCompletions(monaco) {
  if (registeredCompletionProviders.has(monaco)) return;
  for (const [language, entries] of Object.entries(builtInCompletions)) {
    monaco.languages.registerCompletionItemProvider(language, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const prefix = word.word.toLocaleLowerCase();
        if (!prefix) return { suggestions: [] };
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn
        };
        return {
          suggestions: entries
            .filter(([label, , , aliases = []]) =>
              label.toLocaleLowerCase().startsWith(prefix) ||
              aliases.some(alias => alias.toLocaleLowerCase().startsWith(prefix))
            )
            .map(([label, insertText, detail]) => ({
              label,
              detail,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              range
            }))
        };
      }
    });
  }
  registeredCompletionProviders.add(monaco);
}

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
        quickSuggestionsDelay: 50,
        suggestOnTriggerCharacters: true,
        wordBasedSuggestions: "allDocuments",
        snippetSuggestions: "top",
        acceptSuggestionOnEnter: "on",
        tabCompletion: "on",
        bracketPairColorization: { enabled: true },
        autoClosingBrackets: "never",
        autoClosingQuotes: "never",
        autoIndent: "none"
      }}
      onMount={(editor, monaco) => {
        editorRef.current = editor;
        registerBuiltInCompletions(monaco);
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
