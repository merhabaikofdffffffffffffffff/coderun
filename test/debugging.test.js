import { describe, expect, it } from "vitest";
import { instrumentJavaScript } from "../src/debugging.js";

describe("JavaScript breakpoint instrumentation", () => {
  it("inserts debugger statements without shifting source line numbers", () => {
    const source = "const a = 1;\nconst b = 2;\nconsole.log(a + b);";
    expect(instrumentJavaScript(source, [2])).toBe(
      "const a = 1;\ndebugger; const b = 2;\nconsole.log(a + b);"
    );
  });

  it("ignores template literal content and continuation expressions", () => {
    const source = "const text = `hello\nworld`;\nconst total = (\n  1 +\n  2\n);";
    expect(instrumentJavaScript(source, [2, 4, 5])).toBe(source);
  });

  it("does not change source when there are no valid breakpoints", () => {
    const source = "console.log('ok');";
    expect(instrumentJavaScript(source, [0, -1, 1.5])).toBe(source);
  });
});
