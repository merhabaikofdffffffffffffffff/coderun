import { describe, expect, it } from "vitest";
import { uniqueFileName } from "../src/file-naming.js";

describe("duplicate file names", () => {
  it("creates a numbered copy instead of opening or replacing the existing file", () => {
    expect(uniqueFileName("notes.txt", ["notes.txt"])).toBe("notes (2).txt");
  });

  it("increments the suffix when the first numbered copy already exists", () => {
    expect(uniqueFileName("app.js", ["app.js", "app (2).js"])).toBe("app (3).js");
  });

  it("keeps folders and extensions, and checks names without case sensitivity", () => {
    expect(uniqueFileName("pages/Index.HTML", ["pages/index.html", "pages/Index (2).HTML"]))
      .toBe("pages/Index (3).HTML");
  });

  it("does not change a name that is not already in use", () => {
    expect(uniqueFileName("fresh.css", ["app.css"])).toBe("fresh.css");
  });
});
