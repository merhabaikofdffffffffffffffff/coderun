import { describe, expect, it } from "vitest";
import { formatCode } from "../src/formatting.js";

describe("Prettier formatting", () => {
  it("formats JavaScript using the browser-compatible Babel and ESTree plugins", async () => {
    await expect(formatCode("const value={foo:1}", "JavaScript", "test.js"))
      .resolves.toBe('const value = { foo: 1 };\n');
  });

  it("formats JSON and HTML with their language plugins", async () => {
    await expect(formatCode('{"ready":true}', "JSON", "test.json"))
      .resolves.toBe('{ "ready": true }\n');
    await expect(formatCode("<main><h1>Hi</h1></main>", "HTML", "test.html"))
      .resolves.toBe("<main><h1>Hi</h1></main>\n");
  });

  it("reports languages without a formatter instead of silently changing them", async () => {
    await expect(formatCode("print('hello')", "Python", "test.py"))
      .rejects.toThrow("Prettier Python dilini desteklemiyor.");
  });
});
