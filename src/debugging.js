const SKIP_LINE = /^(?:else\b|catch\b|finally\b|case\b|default\s*:|\*|\/\/)/;

export function instrumentJavaScript(source, breakpointLines = []) {
  if (typeof source !== "string" || !breakpointLines?.length) return source;
  const selected = new Set(breakpointLines.filter(line => Number.isInteger(line) && line > 0));
  if (!selected.size) return source;
  const lines = source.split("\n");
  let inBlockComment = false;
  let inTemplate = false;
  let parenDepth = 0;
  let bracketDepth = 0;

  return lines.map((line, index) => {
    const trimmed = line.trim();
    const canInstrument = selected.has(index + 1) &&
      trimmed.length > 0 &&
      !inBlockComment &&
      !inTemplate &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      !SKIP_LINE.test(trimmed);
    let quote = "";
    let escaped = false;
    let lineComment = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i], next = line[i + 1];
      if (lineComment) break;
      if (inBlockComment) {
        if (char === "*" && next === "/") { inBlockComment = false; i++; }
        continue;
      }
      if (inTemplate) {
        if (escaped) { escaped = false; continue; }
        if (char === "\\") { escaped = true; continue; }
        if (char === "`") inTemplate = false;
        continue;
      }
      if (quote) {
        if (escaped) { escaped = false; continue; }
        if (char === "\\") { escaped = true; continue; }
        if (char === quote) quote = "";
        continue;
      }
      if (char === "/" && next === "/") { lineComment = true; break; }
      if (char === "/" && next === "*") { inBlockComment = true; i++; continue; }
      if (char === "`") { inTemplate = true; continue; }
      if (char === "'" || char === '"') { quote = char; continue; }
      if (char === "(") parenDepth++;
      else if (char === ")") parenDepth = Math.max(0, parenDepth - 1);
      else if (char === "[") bracketDepth++;
      else if (char === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    }

    if (!canInstrument) return line;
    const indent = line.match(/^\s*/)?.[0] || "";
    return indent + "debugger; " + line.slice(indent.length);
  }).join("\n");
}
