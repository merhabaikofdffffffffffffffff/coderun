import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyzeImagePixels,
  buildImageHtml,
  maskOcrTextForVector,
  sliceImageRegions,
  traceImageSvg
} from "../src/image-to-html.js";

afterEach(() => vi.unstubAllGlobals());

describe("image OCR HTML generation", () => {
  it("embeds escaped text in a single HTML document and maps OCR boxes to percentages", () => {
    const html = buildImageHtml([
      { text: "Başlık <test>", bbox: { x0: 100, y0: 50, x1: 300, y1: 90 } }
    ], 1000, 500);

    expect(html).toContain("<style>");
    expect(html).toContain('lang="tr"');
    expect(html).toContain("--x:10%;--y:10%;--w:20%;--h:8%");
    expect(html).toContain("Başlık &lt;test&gt;");
    expect(html).not.toContain("Başlık <test>");
  });

  it("creates an empty but valid canvas for images without recognized text", () => {
    const html = buildImageHtml([], 640, 480);

    expect(html).toContain("aspect-ratio: 640 / 480");
    expect(html).toContain('<section class="canvas"');
  });

  it("detects the edge background, colored regions, and OCR text color from pixels", () => {
    const width = 100;
    const height = 80;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const inCard = x >= 20 && x < 80 && y >= 16 && y < 64;
        const pixel = inCard ? [40, 100, 200] : [240, 240, 240];
        data.set([...pixel, 255], offset);
      }
    }
    const line = { text: "Başlık", bbox: { x0: 30, y0: 28, x1: 70, y1: 46 } };
    for (let y = 32; y < 40; y++) {
      for (const x of [39, 40, 48, 49, 58, 59]) {
        const offset = (y * width + x) * 4;
        data.set([240, 240, 240, 255], offset);
      }
    }

    const analysis = analyzeImagePixels({ data, width, height }, width, height, [line]);
    const html = buildImageHtml([line], width, height, analysis);

    expect(analysis.background).toBe("#f0f0f0");
    expect(analysis.regions.some(region => region.color === "#2864c8")).toBe(true);
    expect(analysis.textStyles.get(line).color).toBe("#f0f0f0");
    expect(html).toContain("background: #f0f0f0");
    expect(html).toContain("--region-color:#2864c8");
    expect(html).toContain("--text-color:#f0f0f0");
  });

  it("finds detailed non-text image areas for embedded PNG slicing", () => {
    const width = 100;
    const height = 80;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const detailed = x >= 20 && x < 80 && y >= 12 && y < 68;
        const shade = (x + y) % 2 ? 20 : 235;
        const pixel = detailed ? [shade, shade, shade] : [240, 240, 240];
        data.set([...pixel, 255], offset);
      }
    }

    const analysis = analyzeImagePixels({ data, width, height }, width, height);
    const slice = analysis.visualRegions.find(region =>
      region.x < 0.25 && region.y < 0.2 && region.width > 0.4 && region.height > 0.4
    );
    const html = buildImageHtml([], width, height, {
      ...analysis,
      visualSlices: slice ? [{ ...slice, src: "data:image/png;base64,c2xpY2U=" }] : []
    });

    expect(slice).toBeDefined();
    expect(html).toContain('<img class="visual-slice"');
    expect(html).toContain("data:image/png;base64,c2xpY2U=");
  });

  it("crops detected source coordinates and embeds the PNG data URL", () => {
    const cropContext = { drawImage: vi.fn() };
    const cropCanvas = {
      getContext: () => cropContext,
      toDataURL: () => "data:image/png;base64,cHJldmlldw=="
    };
    vi.stubGlobal("document", { createElement: () => cropCanvas });
    const source = { width: 100, height: 50 };

    const result = sliceImageRegions(source, [
      { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
    ]);

    expect(cropCanvas.width).toBe(30);
    expect(cropCanvas.height).toBe(20);
    expect(cropContext.drawImage).toHaveBeenCalledWith(source, 10, 10, 30, 20, 0, 0, 30, 20);
    expect(result.slices[0].src).toBe("data:image/png;base64,cHJldmlldw==");
    expect(result.omitted).toBe(0);
  });

  it("emits a CSS linear gradient for a smoothly changing color region", () => {
    const width = 120;
    const height = 80;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const shade = Math.round(30 + (x / (width - 1)) * 200);
        const offset = (y * width + x) * 4;
        data.set([shade, shade, shade, 255], offset);
      }
    }

    const analysis = analyzeImagePixels({ data, width, height }, width, height);
    const html = buildImageHtml([], width, height, analysis);

    expect(analysis.visualRegions.some(region => region.gradient?.direction === "to right")).toBe(true);
    expect(html).toContain("linear-gradient(to right");
  });

  it("estimates a soft card shadow from progressively lighter surrounding pixels", () => {
    const width = 120;
    const height = 100;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const inCard = x >= 40 && x < 80 && y >= 30 && y < 70;
        const inShadow = x >= 37 && x < 83 && y >= 27 && y < 73 && !inCard;
        const pixel = inCard ? [40, 100, 200] : inShadow ? [200, 200, 200] : [240, 240, 240];
        data.set([...pixel, 255], (y * width + x) * 4);
      }
    }

    const analysis = analyzeImagePixels({ data, width, height }, width, height);
    const card = analysis.regions.find(region => region.color === "#2864c8");
    const html = buildImageHtml([], width, height, analysis);

    expect(card?.shadow).toMatch(/^0 6px 18px rgba\(/);
    expect(html).toContain("--region-shadow:0 6px 18px rgba(0, 0, 0,");
  });

  it("makes OCR foreground pixels transparent while preserving the surrounding artwork", () => {
    const line = { bbox: { x0: 1, y0: 0, x1: 2, y1: 1 } };
    const imageData = {
      width: 3,
      height: 1,
      data: new Uint8ClampedArray([
        240, 240, 240, 255,
        20, 20, 20, 255,
        240, 240, 240, 255
      ])
    };

    const masked = maskOcrTextForVector(
      imageData,
      [line],
      new Map([[line, { color: "#141414" }]]),
      3,
      1
    );

    expect(masked.data[3]).toBe(255);
    expect(masked.data[7]).toBe(0);
    expect(masked.data[11]).toBe(255);
  });

  it("embeds a dynamically traced SVG artwork layer behind the existing HTML layers", async () => {
    const imageTracerModule = await import("imagetracerjs");
    const imageTracer = imageTracerModule.default ?? imageTracerModule;
    const data = new Uint8ClampedArray(8 * 8 * 4);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const color = x < 4 ? [20, 80, 160] : [240, 220, 80];
        data.set([...color, 255], (y * 8 + x) * 4);
      }
    }
    const svg = traceImageSvg(imageTracer, { width: 8, height: 8, data });
    const html = buildImageHtml([], 8, 8, {
      vectorSvg: svg,
      regions: [{ x: 0, y: 0, width: 1, height: 1, color: "#123456" }]
    });

    expect(svg).toContain("<path");
    expect(html).toContain('<div class="vector-art" aria-hidden="true">');
    expect(html.indexOf('class="vector-art"')).toBeLessThan(html.indexOf('class="color-region"'));
  });
});
