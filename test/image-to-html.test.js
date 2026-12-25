import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyzeImagePixels,
  buildImageHtml,
  clusterOcrWords,
  filterReliableOcrWords,
  filterReliableOcrLines,
  isIconImage,
  maskOcrTextForVector,
  normalizePaddleOcrItems,
  preparePotraceCanvas,
  quantizeImageForVector,
  sliceImageRegions,
  traceImageSvg
} from "../src/image-to-html.js";

afterEach(() => vi.unstubAllGlobals());

describe("image OCR HTML generation", () => {
  it("uses icon mode only when both dimensions are at most 320px", () => {
    expect(isIconImage(320, 320)).toBe(true);
    expect(isIconImage(321, 320)).toBe(false);
    expect(isIconImage(320, 321)).toBe(false);
  });

  it("normalizes PaddleOCR polygons to confidence-scored OCR boxes", () => {
    expect(normalizePaddleOcrItems([
      {
        text: "Şüphesiz",
        score: 0.91,
        poly: [[12, 8], [62, 8], [62, 28], [12, 28]]
      },
      { text: "bad polygon", score: 0.99, poly: [[0, 0], [1, 1]] },
      { text: "no score", poly: [[0, 0], [2, 0], [2, 2], [0, 2]] }
    ])).toEqual([
      {
        text: "Şüphesiz",
        confidence: 91,
        bbox: { x0: 12, y0: 8, x1: 62, y1: 28 }
      }
    ]);
  });

  it("filters symbol-only, short consonant-only, numeric, and square icon OCR", () => {
    const words = [
      { text: "88", confidence: 99, bbox: { x0: 0, y0: 0, x1: 20, y1: 20 } },
      { text: "→", confidence: 99, bbox: { x0: 30, y0: 0, x1: 50, y1: 20 } },
      { text: "!@", confidence: 99, bbox: { x0: 55, y0: 0, x1: 75, y1: 20 } },
      { text: "Mlk", confidence: 99, bbox: { x0: 60, y0: 0, x1: 80, y1: 20 } },
      { text: "Home", confidence: 99, bbox: { x0: 90, y0: 0, x1: 114, y1: 20 } },
      { text: "Mülk", confidence: 99, bbox: { x0: 120, y0: 0, x1: 150, y1: 20 } },
      { text: "Şüphesiz", confidence: 99, bbox: { x0: 160, y0: 0, x1: 220, y1: 20 } }
    ];

    expect(filterReliableOcrWords(words).map(word => word.text)).toEqual(["Mülk", "Şüphesiz"]);
  });

  it("embeds escaped text in a single HTML document and maps OCR boxes to percentages", () => {
    const html = buildImageHtml([
      { text: "Başlık <test>", confidence: 90, bbox: { x0: 100, y0: 50, x1: 300, y1: 90 } }
    ], 1000, 500);

    expect(html).toContain("<style>");
    expect(html).toContain('lang="tr"');
    expect(html).toContain("--x:10%;--y:10%;--w:20%;--h:8%");
    expect(html).toContain("Başlık &lt;test&gt;");
    expect(html).not.toContain("Başlık <test>");
    expect(html).toContain("width: max-content; min-width: var(--w); max-width: calc(var(--w) + 4px);");
    expect(html).toContain("overflow: visible");
    expect(html).toContain("height: var(--h); display: flex; align-items: center; overflow: visible; background: transparent;");
    expect(html).toContain("font-size: var(--font-size)");
  });

  it("fits OCR font size to both the text height and available box width", () => {
    const text = "Paste";
    const width = 30;
    const height = 20;
    const imageWidth = 1000;
    const html = buildImageHtml([
      { text, confidence: 90, bbox: { x0: 0, y0: 0, x1: width, y1: height } }
    ], imageWidth, 100);
    const fontSizeCqw = Number(html.match(/--font-size:([\d.]+)cqw/)?.[1]);
    const expectedFontSize = Math.min(height * 0.72, (width / text.length) * 1.65);

    expect(fontSizeCqw * imageWidth / 100).toBeCloseTo(expectedFontSize);
    expect(html).toContain("max-width: calc(var(--w) + 4px)");
  });

  it("shifts colliding same-row OCR text blocks to avoid overlap", () => {
    const html = buildImageHtml([
      { text: "Mülk", confidence: 90, bbox: { x0: 100, y0: 10, x1: 200, y1: 30 } },
      { text: "ayeti", confidence: 90, bbox: { x0: 110, y0: 10, x1: 160, y1: 30 } }
    ], 1000, 100);
    const positions = [...html.matchAll(/class="text-block" style="--x:([\d.]+)%/g)]
      .map(match => Number(match[1]));

    expect(positions).toHaveLength(2);
    expect(positions[0]).toBe(10);
    expect(positions[1]).toBeGreaterThan(13);
  });

  it("does not render OCR text below 82 confidence", () => {
    const html = buildImageHtml([
      { text: "El yazısı", confidence: 81, bbox: { x0: 10, y0: 10, x1: 90, y1: 30 } }
    ], 100, 50);

    expect(html).not.toContain("El yazısı");
    expect(html).not.toContain('class="text-block"');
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
    const line = { text: "Başlık", confidence: 90, bbox: { x0: 30, y0: 28, x1: 70, y1: 46 } };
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

  it("chooses darker ink pixels when the dominant text color has low background contrast", () => {
    const width = 50;
    const height = 20;
    const background = [230, 235, 240, 255];
    const lightInk = [200, 205, 210, 255];
    const darkInk = [170, 175, 180, 255];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let offset = 0; offset < data.length; offset += 4) {
      data.set(background, offset);
    }
    const line = {
      text: "Kitaplık",
      confidence: 95,
      bbox: { x0: 10, y0: 5, x1: 40, y1: 15 }
    };
    for (let x = 20; x < 30; x++) data.set(lightInk, (10 * width + x) * 4);
    data.set(darkInk, (8 * width + 12) * 4);
    data.set(darkInk, (9 * width + 12) * 4);

    const analysis = analyzeImagePixels({ data, width, height }, width, height, [line], {
      vectorArtwork: true
    });
    const html = buildImageHtml([line], width, height, analysis);

    expect(analysis.textStyles.get(line).color).toBe("#b4b9be");
    expect(html).toContain('style="--x:24%;--y:25%');
  });

  it("skips grid-based region analysis when vector artwork is requested", () => {
    const width = 24;
    const height = 24;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const color = x < 12 ? [20, 80, 160] : [240, 220, 80];
        data.set([...color, 255], (y * width + x) * 4);
      }
    }

    const analysis = analyzeImagePixels(
      { data, width, height },
      width,
      height,
      [],
      { vectorArtwork: true }
    );

    expect(analysis.regions).toEqual([]);
    expect(analysis.visualRegions).toEqual([]);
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

  it("drops low-confidence and single-character OCR while keeping reliable text", () => {
    const reliableLine = { text: "Başlık", confidence: 85 };
    const unreliableLine = { text: "Karışık", confidence: 84 };
    const falseGlyph = { text: "6", confidence: 99 };
    const validShortWord = { text: "UI", confidence: 99 };

    expect(filterReliableOcrLines([
      reliableLine,
      unreliableLine,
      falseGlyph,
      validShortWord,
      { text: "88", confidence: 99, bbox: { x0: 1, y0: 1, x1: 9, y1: 9 } },
      { text: "Mlk", confidence: 99 },
      { text: "Mülk", confidence: 99, bbox: { x0: 0, y0: 0, x1: 30, y1: 20 } },
      { text: "Home", confidence: 99, bbox: { x0: 0, y0: 0, x1: 20, y1: 20 } },
      { text: "belirsiz" }
    ])).toEqual([
      reliableLine,
      validShortWord,
      { text: "Mülk", confidence: 99, bbox: { x0: 0, y0: 0, x1: 30, y1: 20 } }
    ]);
    expect(filterReliableOcrLines([
      { text: "Arama", confidence: 70 },
      { text: "Düşük", confidence: 69 }
    ], 70).map(line => line.text)).toEqual(["Arama"]);
  });

  it("clusters nearby OCR words without joining distant card headings", () => {
    const words = [
      { text: "Ads", confidence: 92, bbox: { x0: 100, y0: 10, x1: 130, y1: 30 } },
      { text: "/", confidence: 92, bbox: { x0: 132, y0: 10, x1: 134, y1: 30 } },
      { text: "Trackers", confidence: 92, bbox: { x0: 136, y0: 10, x1: 210, y1: 30 } },
      { text: "Malware", confidence: 96, bbox: { x0: 330, y0: 10, x1: 410, y1: 30 } },
      { text: "Scam", confidence: 96, bbox: { x0: 600, y0: 10, x1: 660, y1: 30 } },
      { text: "★", confidence: 99, bbox: { x0: 700, y0: 10, x1: 710, y1: 30 } }
    ];

    expect(clusterOcrWords(words, 70).map(group => ({
      text: group.text,
      x: group.bbox.x0
    }))).toEqual([
      { text: "Ads/Trackers", x: 100 },
      { text: "Malware", x: 330 },
      { text: "Scam", x: 600 }
    ]);
    expect(filterReliableOcrWords(words).some(word => word.text === "★")).toBe(false);
  });

  it("keeps adjacent button labels in separate OCR blocks when their gap exceeds 0.6 word heights", () => {
    const words = [
      { text: "Paste", confidence: 95, bbox: { x0: 10, y0: 10, x1: 50, y1: 30 } },
      { text: "Delete", confidence: 95, bbox: { x0: 68, y0: 10, x1: 108, y1: 30 } }
    ];

    expect(clusterOcrWords(words, 70).map(group => group.text)).toEqual(["Paste", "Delete"]);
  });

  it("keeps short Turkish words separate when their box gap exceeds 0.6 word heights", () => {
    const words = [
      { text: "Alim", confidence: 95, bbox: { x0: 5, y0: 10, x1: 20, y1: 20 } },
      { text: "Semi", confidence: 95, bbox: { x0: 29, y0: 10, x1: 44, y1: 20 } },
      { text: "Basir", confidence: 95, bbox: { x0: 53, y0: 10, x1: 68, y1: 20 } }
    ];

    expect(clusterOcrWords(words, 82).map(group => group.text)).toEqual(["Alim", "Semi", "Basir"]);
  });

  it("does not join OCR words when a dark vertical divider lies between their boxes", () => {
    const width = 40;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let offset = 0; offset < data.length; offset += 4) {
      data.set([255, 255, 255, 255], offset);
    }
    for (let y = 5; y < 15; y++) {
      data.set([20, 20, 20, 255], (y * width + 17) * 4);
    }
    const words = [
      { text: "Alim", confidence: 95, bbox: { x0: 2, y0: 5, x1: 16, y1: 15 } },
      { text: "Semi", confidence: 95, bbox: { x0: 18, y0: 5, x1: 32, y1: 15 } }
    ];

    expect(clusterOcrWords(words, 82, { data, width, height }).map(group => group.text))
      .toEqual(["Alim", "Semi"]);
  });

  it("constrains text inside a detected closed dark container", () => {
    const width = 60;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const isBorder = x === 5 || x === 54 || y === 5 || y === 34;
        const color = isBorder ? [20, 20, 20, 255] : [255, 255, 255, 255];
        data.set(color, (y * width + x) * 4);
      }
    }
    const line = {
      text: "Evrendeki Düzen",
      confidence: 95,
      bbox: { x0: 15, y0: 15, x1: 35, y1: 25 }
    };
    const analysis = analyzeImagePixels({ data, width, height }, width, height, [line], {
      vectorArtwork: true
    });
    const html = buildImageHtml([line], width, height, analysis);
    const containerWidth = Number(html.match(/--container-width:([\d.]+)%/)?.[1]);

    expect(html).toContain('class="text-block in-container"');
    expect(html).toContain("--container-width:");
    expect(containerWidth).toBeCloseTo((35 / width) * 100);
    expect(html).toContain("white-space: normal; overflow-wrap: break-word;");
  });

  it("replaces OCR foreground pixels with the local background for vector tracing", () => {
    const line = { confidence: 90, bbox: { x0: 1, y0: 0, x1: 2, y1: 1 } };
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
      new Map([[line, { color: "#141414", background: "#f0f0f0" }]]),
      3,
      1
    );

    expect(masked.data[3]).toBe(255);
    expect([...masked.data.slice(4, 8)]).toEqual([240, 240, 240, 255]);
    expect(masked.data[11]).toBe(255);
  });

  it("replaces only ink pixels using the modal color from the local border ring", () => {
    const width = 20;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let offset = 0; offset < data.length; offset += 4) {
      data.set([238, 238, 238, 255], offset);
    }
    data.set([200, 200, 200, 255], (6 * width + 6) * 4);
    data.set([20, 20, 20, 255], (9 * width + 9) * 4);
    data.set([255, 0, 0, 255], (10 * width + 10) * 4);
    const word = { confidence: 90, bbox: { x0: 8, y0: 8, x1: 12, y1: 12 } };
    const masked = maskOcrTextForVector(
      { width, height, data },
      [word],
      new Map([[word, { color: "#141414", background: "#eeeeee" }]]),
      width,
      height
    );

    expect([...masked.data.slice((9 * width + 9) * 4, (9 * width + 9) * 4 + 4)])
      .toEqual([238, 238, 238, 255]);
    expect([...masked.data.slice((10 * width + 10) * 4, (10 * width + 10) * 4 + 4)])
      .toEqual([255, 0, 0, 255]);
    expect([...masked.data.slice((6 * width + 6) * 4, (6 * width + 6) * 4 + 4)])
      .toEqual([200, 200, 200, 255]);
  });

  it("leaves low-confidence OCR pixels unmasked", () => {
    const line = { confidence: 81, bbox: { x0: 1, y0: 1, x1: 2, y1: 2 } };
    const imageData = {
      width: 3,
      height: 3,
      data: new Uint8ClampedArray(3 * 3 * 4).fill(17)
    };
    const masked = maskOcrTextForVector(
      imageData,
      [line],
      new Map([[line, { background: "#eeeeee" }]]),
      3,
      3
    );

    expect([...masked.data]).toEqual([...imageData.data]);
  });

  it("snaps near-background and antialiased dark pixels to dominant colors", () => {
    const pixels = [
      [240, 240, 240], [240, 240, 240], [240, 240, 240], [240, 240, 240],
      [212, 212, 212],
      [32, 32, 32], [32, 32, 32], [32, 32, 32], [32, 32, 32],
      [80, 80, 80]
    ];
    const imageData = {
      width: pixels.length,
      height: 1,
      data: new Uint8ClampedArray(pixels.flatMap(color => [...color, 255]))
    };

    const quantized = quantizeImageForVector(imageData, "#f0f0f0");

    expect([...quantized.data.slice(16, 20)]).toEqual([240, 240, 240, 255]);
    expect([...quantized.data.slice(36, 40)]).toEqual([32, 32, 32, 255]);
  });

  it("flattens transparency, upscales 8x, blurs, thresholds, and removes tiny specks", () => {
    const sourceContext = {
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: vi.fn()
    };
    const scaledData = new Uint8ClampedArray(16 * 16 * 4);
    for (let index = 0; index < scaledData.length; index += 4) {
      scaledData.set([240, 240, 240, 255], index);
    }
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        scaledData.set([159, 159, 159, 255], (y * 16 + x) * 4);
      }
    }
    scaledData.set([160, 160, 160, 255], (5 * 16 + 5) * 4);
    scaledData.set([0, 0, 0, 255], (8 * 16 + 8) * 4);
    const targetContext = {
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      getImageData: () => ({ width: 16, height: 16, data: scaledData }),
      createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: vi.fn()
    };
    const sourceCanvas = { getContext: () => sourceContext };
    const outputCanvas = { getContext: () => targetContext };
    const canvases = [sourceCanvas, outputCanvas];
    vi.stubGlobal("document", { createElement: () => canvases.shift() });

    const canvas = preparePotraceCanvas({
      width: 2,
      height: 2,
      data: new Uint8ClampedArray([
        20, 20, 20, 0, 20, 20, 20, 255,
        20, 20, 20, 255, 240, 240, 240, 255
      ])
    });

    expect([...sourceContext.putImageData.mock.calls[0][0].data.slice(0, 4)]).toEqual([255, 255, 255, 255]);
    expect(canvas.width).toBe(16);
    expect(canvas.height).toBe(16);
    expect(targetContext.fillStyle).toBe("#ffffff");
    expect(targetContext.fillRect).toHaveBeenCalledWith(0, 0, 16, 16);
    expect(targetContext.drawImage).toHaveBeenCalledWith(sourceCanvas, 0, 0, 16, 16);
    expect(targetContext.imageSmoothingEnabled).toBe(true);
    expect(targetContext.filter).toBe("blur(2px)");
    expect(targetContext.putImageData).toHaveBeenCalledTimes(1);
    const output = targetContext.putImageData.mock.calls[0][0].data;
    expect([...output.slice(0, 4)]).toEqual([17, 17, 17, 255]);
    expect([...output.slice((5 * 16 + 5) * 4, (5 * 16 + 5) * 4 + 4)]).toEqual([255, 255, 255, 255]);
    expect([...output.slice((8 * 16 + 8) * 4, (8 * 16 + 8) * 4 + 4)]).toEqual([255, 255, 255, 255]);
  });

  it("configures Potrace for smooth Bezier curves", async () => {
    let options;
    const inputCanvas = {};
    const potrace = async (source, traceOptions) => {
      expect(source).toBe(inputCanvas);
      options = traceOptions;
      return '<svg viewBox="0 0 1 1"><path d="M0 0 C0 1 1 1 1 0"/></svg>';
    };

    await traceImageSvg(potrace, inputCanvas);

    expect(options).toMatchObject({
      turdsize: 10,
      alphamax: 1.2,
      opticurve: 1,
      opttolerance: 0.2,
      extractcolors: false,
      posterizelevel: 2
    });
  });

  it("embeds the Potrace SVG layer instead of coarse grid and crop overlays", async () => {
    const svg = await traceImageSvg(
      async () => '<svg viewBox="0 0 8 8"><path d="M0 0 C0 8 8 8 8 0"/></svg>',
      { width: 8, height: 8 }
    );
    const html = buildImageHtml([], 8, 8, {
      vectorSvg: svg,
      regions: [{ x: 0, y: 0, width: 1, height: 1, color: "#123456" }],
      visualRegions: [{
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        gradient: { direction: "to right", from: "#000000", to: "#ffffff" }
      }],
      visualSlices: [{ x: 0, y: 0, width: 1, height: 1, src: "data:image/png;base64,AA==" }]
    });

    expect(svg).toContain("<path");
    expect(html).toContain('<div class="vector-art" aria-hidden="true">');
    expect(html).not.toContain('class="color-region"');
    expect(html).not.toContain('class="visual-slice"');
  });

  it("uses one full-image fallback rather than grid fragments when SVG is too large", () => {
    const html = buildImageHtml([
      { text: "Başlık", bbox: { x0: 0, y0: 0, x1: 5, y1: 2 } }
    ], 8, 8, {
      useVectorArtwork: true,
      artworkFallback: "data:image/png;base64,AA==",
      regions: [{ x: 0, y: 0, width: 1, height: 1, color: "#123456" }],
      visualSlices: [{ x: 0, y: 0, width: 1, height: 1, src: "data:image/png;base64,AA==" }]
    });

    expect(html).toContain('class="artwork-fallback"');
    expect(html).not.toContain('class="visual-slice"');
    expect(html).not.toContain('class="color-region"');
    expect(html).not.toContain('class="text-block"');
  });

  it("keeps a full-color screenshot base while placing OCR text as live HTML", () => {
    const line = { text: "Ara", confidence: 90, bbox: { x0: 100, y0: 40, x1: 180, y1: 70 } };
    const html = buildImageHtml([line], 1280, 720, {
      useVectorArtwork: true,
      photoBase: "data:image/png;base64,AA==",
      textStyles: new Map([[line, { color: "#333333", bold: false }]])
    });

    expect(html).toContain('class="photo-base"');
    expect(html).toContain("Ara</span>");
    expect(html).toContain("--text-color:#333333");
    expect(html).not.toContain('class="color-region"');
  });
});
