import { describe, expect, it } from "vitest";
import { resolveProjectPath } from "../src/project-preview.js";

describe("project preview asset paths", () => {
  it("resolves root-relative assets from the active ZIP root", () => {
    expect(resolveProjectPath("site/", "/assets/site.css", "site"))
      .toBe("site/assets/site.css");
  });

  it("resolves relative references and prevents leaving the ZIP root", () => {
    expect(resolveProjectPath("site/pages/", "../assets/site.css", "site"))
      .toBe("site/assets/site.css");
    expect(resolveProjectPath("site/pages/", "../../../private.css", "site"))
      .toBe("site/private.css");
  });

  it("keeps external references outside the project file lookup", () => {
    expect(resolveProjectPath("site/", "https://example.com/app.css", "site"))
      .toBeUndefined();
  });
});
