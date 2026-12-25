function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function bounded(value, maximum) {
  return Math.min(maximum, Math.max(0, Number(value) || 0));
}

function quantizedColor(red, green, blue, bucketSize = 24) {
  return [red, green, blue].map(channel => Math.floor(channel / bucketSize)).join(",");
}

function colorHex(red, green, blue) {
  return `#${[red, green, blue].map(channel =>
    Math.round(bounded(channel, 255)).toString(16).padStart(2, "0")
  ).join("")}`;
}

function parseHexColor(value) {
  const match = value?.match(/^#([0-9a-f]{6})$/i);
  if (!match) return null;
  return [
    Number.parseInt(match[1].slice(0, 2), 16),
    Number.parseInt(match[1].slice(2, 4), 16),
    Number.parseInt(match[1].slice(4, 6), 16)
  ];
}

function colorDistance(first, second) {
  return Math.hypot(first[0] - second[0], first[1] - second[1], first[2] - second[2]);
}

function luminance(color) {
  return color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722;
}

function saturation(color) {
  return Math.max(...color) - Math.min(...color);
}

function detectGradientAxis(first, middle, last) {
  const firstDelta = middle.map((channel, index) => channel - first[index]);
  const secondDelta = last.map((channel, index) => channel - middle[index]);
  const firstLength = Math.hypot(...firstDelta);
  const secondLength = Math.hypot(...secondDelta);
  if (Math.min(firstLength, secondLength) < 1 || Math.max(firstLength, secondLength) > 40) return "";
  const alignment = firstDelta.reduce((sum, channel, index) =>
    sum + channel * secondDelta[index], 0) / (firstLength * secondLength);
  const ratio = Math.max(firstLength, secondLength) / Math.min(firstLength, secondLength);
  return alignment > 0.75 && ratio < 3 ? "smooth" : "";
}

function averageColor(pixels) {
  if (!pixels.length) return [255, 255, 255];
  const total = pixels.reduce((sum, color) => [
    sum[0] + color[0],
    sum[1] + color[1],
    sum[2] + color[2]
  ], [0, 0, 0]);
  return total.map(channel => Math.round(channel / pixels.length));
}

function medianColor(pixels) {
  if (!pixels.length) return [255, 255, 255];
  return [0, 1, 2].map(channel => {
    const values = pixels.map(color => color[channel]).sort((first, second) => first - second);
    const middle = Math.floor(values.length / 2);
    return values.length % 2
      ? values[middle]
      : Math.round((values[middle - 1] + values[middle]) / 2);
  });
}

function followsInkColorRamp(color, background, ink) {
  const ramp = ink.map((channel, index) => channel - background[index]);
  const sample = color.map((channel, index) => channel - background[index]);
  const rampLengthSquared = ramp.reduce((sum, channel) => sum + channel ** 2, 0);
  if (rampLengthSquared === 0) return false;
  const projection = sample.reduce((sum, channel, index) => sum + channel * ramp[index], 0) /
    rampLengthSquared;
  if (projection < 0.06 || projection > 1.25) return false;
  const residual = Math.sqrt(sample.reduce((sum, channel, index) =>
    sum + (channel - ramp[index] * projection) ** 2, 0
  ));
  return residual <= Math.max(14, Math.sqrt(rampLengthSquared) * 0.18);
}

function pixelAt(data, width, x, y) {
  const offset = (y * width + x) * 4;
  return [data[offset], data[offset + 1], data[offset + 2]];
}

function dominantCellColor(data, width, height, left, top, step) {
  const buckets = new Map();
  const right = Math.min(width, left + step);
  const bottom = Math.min(height, top + step);
  let variance = 0;
  let edgeTotal = 0;
  let edgeCount = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const color = pixelAt(data, width, x, y);
      const key = quantizedColor(...color);
      const bucket = buckets.get(key) || { count: 0, total: [0, 0, 0] };
      bucket.count++;
      bucket.total[0] += color[0];
      bucket.total[1] += color[1];
      bucket.total[2] += color[2];
      buckets.set(key, bucket);
    }
  }
  const dominant = [...buckets.values()].sort((first, second) => second.count - first.count)[0];
  const average = dominant.total.map(channel => Math.round(channel / dominant.count));
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const color = pixelAt(data, width, x, y);
      variance += colorDistance(color, average) ** 2;
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (x + dx >= right || y + dy >= bottom) continue;
        edgeTotal += colorDistance(color, pixelAt(data, width, x + dx, y + dy));
        edgeCount++;
      }
    }
  }
  return {
    color: average,
    texture: Math.max(
      Math.sqrt(variance / Math.max(1, (right - left) * (bottom - top))),
      edgeTotal / Math.max(1, edgeCount)
    )
  };
}

function findEdgeBackground(data, width, height) {
  const colors = new Map();
  const sampleStep = Math.max(1, Math.floor(Math.max(width, height) / 160));
  const addSample = (x, y) => {
    const color = pixelAt(data, width, x, y);
    const key = quantizedColor(...color);
    const bucket = colors.get(key) || { count: 0, total: [0, 0, 0] };
    bucket.count++;
    bucket.total[0] += color[0];
    bucket.total[1] += color[1];
    bucket.total[2] += color[2];
    colors.set(key, bucket);
  };

  for (let x = 0; x < width; x += sampleStep) {
    addSample(x, 0);
    if (height > 1) addSample(x, height - 1);
  }
  for (let y = sampleStep; y < height - 1; y += sampleStep) {
    addSample(0, y);
    if (width > 1) addSample(width - 1, y);
  }

  const dominant = [...colors.values()].sort((first, second) => second.count - first.count)[0];
  return dominant.total.map(channel => Math.round(channel / dominant.count));
}

function isTextPixel(color, background) {
  return colorDistance(color, background) > 48;
}

function estimateTextStyle(data, width, height, line, sourceWidth, sourceHeight) {
  const scaleX = width / sourceWidth;
  const scaleY = height / sourceHeight;
  const x0 = bounded(Math.floor(line.bbox.x0 * scaleX), width - 1);
  const y0 = bounded(Math.floor(line.bbox.y0 * scaleY), height - 1);
  const x1 = Math.max(x0 + 1, bounded(Math.ceil(line.bbox.x1 * scaleX), width));
  const y1 = Math.max(y0 + 1, bounded(Math.ceil(line.bbox.y1 * scaleY), height));
  const boxWidth = x1 - x0;
  const boxHeight = y1 - y0;
  const borderPixels = [];
  const stepX = Math.max(1, Math.floor(boxWidth / 30));
  const stepY = Math.max(1, Math.floor(boxHeight / 8));
  const paddingX = Math.max(2, Math.floor(boxHeight * 0.35));
  const paddingY = Math.max(2, Math.floor(boxHeight * 0.25));
  const outerX0 = Math.max(0, x0 - paddingX);
  const outerY0 = Math.max(0, y0 - paddingY);
  const outerX1 = Math.min(width, x1 + paddingX);
  const outerY1 = Math.min(height, y1 + paddingY);

  for (let x = outerX0; x < outerX1; x += stepX) {
    borderPixels.push(pixelAt(data, width, x, outerY0));
    borderPixels.push(pixelAt(data, width, x, outerY1 - 1));
  }
  for (let y = outerY0; y < outerY1; y += stepY) {
    borderPixels.push(pixelAt(data, width, outerX0, y));
    borderPixels.push(pixelAt(data, width, outerX1 - 1, y));
  }

  const backgroundBuckets = new Map();
  for (const color of borderPixels) {
    const key = quantizedColor(...color);
    const bucket = backgroundBuckets.get(key) || [];
    bucket.push(color);
    backgroundBuckets.set(key, bucket);
  }
  const localBackground = averageColor(
    [...backgroundBuckets.values()].sort((first, second) => second.length - first.length)[0] || []
  );

  const inkBuckets = new Map();
  const inkSamples = [];
  let inkPixels = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const color = pixelAt(data, width, x, y);
      if (!isTextPixel(color, localBackground)) continue;
      inkSamples.push(color);
      const key = quantizedColor(...color, 16);
      const bucket = inkBuckets.get(key) || { count: 0, total: [0, 0, 0] };
      bucket.count++;
      bucket.total[0] += color[0];
      bucket.total[1] += color[1];
      bucket.total[2] += color[2];
      inkBuckets.set(key, bucket);
      inkPixels++;
    }
  }
  const dominantInk = [...inkBuckets.values()].sort((first, second) => second.count - first.count)[0];
  let inkColor = dominantInk
    ? dominantInk.total.map(channel => Math.round(channel / dominantInk.count))
    : localBackground[0] + localBackground[1] + localBackground[2] > 382
      ? [24, 32, 48]
      : [245, 247, 250];
  if (dominantInk && colorDistance(inkColor, localBackground) < 65 && inkSamples.length) {
    inkSamples.sort((first, second) =>
      (luminance(first) - saturation(first) * 0.25) -
      (luminance(second) - saturation(second) * 0.25)
    );
    const darkestSamples = inkSamples.slice(0, Math.max(1, Math.ceil(inkSamples.length * 0.2)));
    inkColor = averageColor(darkestSamples);
  }
  const boxArea = Math.max(1, boxWidth * boxHeight);
  const inkDensity = inkPixels / boxArea;

  return {
    color: colorHex(...inkColor),
    background: colorHex(...localBackground),
    bold: inkDensity > 0.22
  };
}

function estimateCornerRadius(component, bounds, step) {
  const rows = new Map();
  const columns = new Map();
  for (const index of component) {
    const x = index % bounds.gridWidth;
    const y = Math.floor(index / bounds.gridWidth);
    if (!rows.has(y)) rows.set(y, []);
    if (!columns.has(x)) columns.set(x, []);
    rows.get(y).push(x);
    columns.get(x).push(y);
  }

  const top = rows.get(bounds.minY) || [];
  const bottom = rows.get(bounds.maxY) || [];
  const left = columns.get(bounds.minX) || [];
  const right = columns.get(bounds.maxX) || [];
  const inset = Math.max(
    Math.min(...top) - bounds.minX,
    bounds.maxX - Math.max(...top),
    Math.min(...bottom) - bounds.minX,
    bounds.maxX - Math.max(...bottom),
    Math.min(...left) - bounds.minY,
    bounds.maxY - Math.max(...left),
    Math.min(...right) - bounds.minY,
    bounds.maxY - Math.max(...right),
    0
  );
  return Math.min(inset * step, bounds.width * 0.12, bounds.height * 0.12);
}

function estimateBoxShadow(data, width, height, bounds, background, step) {
  const sampleRing = distance => {
    const colors = [];
    const left = bounds.left - distance;
    const right = bounds.right + distance;
    const top = bounds.top - distance;
    const bottom = bounds.bottom + distance;
    const sampleStep = Math.max(1, Math.floor(step / 2));
    for (let x = left; x <= right; x += sampleStep) {
      if (x >= 0 && x < width && top >= 0) colors.push(pixelAt(data, width, x, top));
      if (x >= 0 && x < width && bottom < height) colors.push(pixelAt(data, width, x, bottom));
    }
    for (let y = top; y <= bottom; y += sampleStep) {
      if (y >= 0 && y < height && left >= 0) colors.push(pixelAt(data, width, left, y));
      if (y >= 0 && y < height && right < width) colors.push(pixelAt(data, width, right, y));
    }
    return colors.length ? luminance(averageColor(colors)) : luminance(background);
  };

  const near = sampleRing(step);
  const middle = sampleRing(step * 3);
  const far = sampleRing(step * 6);
  const backgroundLuminance = luminance(background);
  const shadowDepth = far - near;
  if (shadowDepth < 12 || Math.abs(far - backgroundLuminance) > 36 ||
    near > middle - 2 || middle > far + 4) return undefined;
  const alpha = Math.min(0.35, Math.max(0.04, shadowDepth / 255 * 1.5));
  return `0 6px 18px rgba(0, 0, 0, ${alpha.toFixed(2)})`;
}

function detectColorRegions(data, width, height, background) {
  const step = Math.max(2, Math.ceil(Math.max(width, height) / 180));
  const gridWidth = Math.ceil(width / step);
  const gridHeight = Math.ceil(height / step);
  const gridSize = gridWidth * gridHeight;
  const keys = new Array(gridSize);
  const colors = new Array(gridSize);
  const backgroundKey = quantizedColor(...background);

  for (let gy = 0; gy < gridHeight; gy++) {
    for (let gx = 0; gx < gridWidth; gx++) {
      const index = gy * gridWidth + gx;
      const x = gx * step;
      const y = gy * step;
      const { color } = dominantCellColor(data, width, height, x, y, step);
      colors[index] = color;
      const key = quantizedColor(...color);
      if (key === backgroundKey || colorDistance(color, background) < 38) {
        keys[index] = null;
      } else {
        keys[index] = key;
      }
    }
  }

  const visited = new Uint8Array(gridSize);
  const regions = [];
  for (let start = 0; start < gridSize; start++) {
    if (!keys[start] || visited[start]) continue;
    const key = keys[start];
    const component = [];
    const queue = [start];
    visited[start] = 1;
    let minX = gridWidth;
    let minY = gridHeight;
    let maxX = -1;
    let maxY = -1;
    const componentColors = [];

    for (let cursor = 0; cursor < queue.length; cursor++) {
      const index = queue[cursor];
      const x = index % gridWidth;
      const y = Math.floor(index / gridWidth);
      component.push(index);
      componentColors.push(colors[index]);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      const neighbors = [
        x > 0 ? index - 1 : -1,
        x + 1 < gridWidth ? index + 1 : -1,
        y > 0 ? index - gridWidth : -1,
        y + 1 < gridHeight ? index + gridWidth : -1
      ];
      for (const neighbor of neighbors) {
        if (neighbor < 0 || visited[neighbor] || keys[neighbor] !== key) continue;
        visited[neighbor] = 1;
        queue.push(neighbor);
      }
    }

    const left = minX * step;
    const top = minY * step;
    const right = Math.min(width, (maxX + 1) * step);
    const bottom = Math.min(height, (maxY + 1) * step);
    const boxWidth = right - left;
    const boxHeight = bottom - top;
    const areaRatio = (component.length * step * step) / (width * height);
    if (areaRatio < 0.0015 || boxWidth < width * 0.025 || boxHeight < height * 0.02) continue;

    const bounds = {
      gridWidth,
      minX,
      minY,
      maxX,
      maxY,
      width: boxWidth,
      height: boxHeight
    };
    const [red, green, blue] = averageColor(componentColors);
    regions.push({
      x: left / width,
      y: top / height,
      width: boxWidth / width,
      height: boxHeight / height,
      color: colorHex(red, green, blue),
      radius: estimateCornerRadius(component, bounds, step) / width,
      shadow: estimateBoxShadow(data, width, height, {
        left,
        top,
        right,
        bottom
      }, background, step)
    });
  }

  return regions.sort((first, second) =>
    (second.width * second.height) - (first.width * first.height)
  );
}

function detectVisualRegions(data, width, height, lines) {
  const step = Math.max(2, Math.ceil(Math.max(width, height) / 180));
  const gridWidth = Math.ceil(width / step);
  const gridHeight = Math.ceil(height / step);
  const gridSize = gridWidth * gridHeight;
  const candidates = new Uint8Array(gridSize);
  const visited = new Uint8Array(gridSize);
  const cellColors = new Array(gridSize);
  const eligible = new Uint8Array(gridSize);
  const gradientAxes = new Array(gridSize);
  const scaledLines = lines.filter(line => line.bbox).map(line => ({
    x0: line.bbox.x0 * width / (line.sourceWidth || width),
    y0: line.bbox.y0 * height / (line.sourceHeight || height),
    x1: line.bbox.x1 * width / (line.sourceWidth || width),
    y1: line.bbox.y1 * height / (line.sourceHeight || height)
  }));

  for (let gy = 0; gy < gridHeight; gy++) {
    for (let gx = 0; gx < gridWidth; gx++) {
      const index = gy * gridWidth + gx;
      const x = gx * step;
      const y = gy * step;
      const { color, texture } = dominantCellColor(data, width, height, x, y, step);
      cellColors[index] = color;
      const centerX = x + step / 2;
      const centerY = y + step / 2;
      const overlapsText = scaledLines.some(line =>
        centerX >= line.x0 - step * 1.5 && centerX <= line.x1 + step * 1.5 &&
        centerY >= line.y0 - step * 1.5 && centerY <= line.y1 + step * 1.5
      );
      if (overlapsText) continue;
      eligible[index] = 1;
      if (texture >= 24) candidates[index] = 1;
    }
  }

  for (let gy = 1; gy < gridHeight - 1; gy++) {
    for (let gx = 1; gx < gridWidth - 1; gx++) {
      const index = gy * gridWidth + gx;
      if (!eligible[index]) continue;
      const color = cellColors[index];
      const horizontal = gx > 0 && gx + 1 < gridWidth &&
        detectGradientAxis(cellColors[index - 1], color, cellColors[index + 1]);
      const vertical = gy > 0 && gy + 1 < gridHeight &&
        detectGradientAxis(cellColors[index - gridWidth], color, cellColors[index + gridWidth]);
      if (horizontal || vertical) {
        candidates[index] = 1;
        gradientAxes[index] = horizontal && vertical ? "both" : horizontal ? "horizontal" : "vertical";
      }
    }
  }

  const regions = [];
  for (let start = 0; start < gridSize; start++) {
    if (!candidates[start] || visited[start]) continue;
    const component = [];
    const queue = [start];
    visited[start] = 1;
    let minX = gridWidth;
    let minY = gridHeight;
    let maxX = -1;
    let maxY = -1;
    let horizontalGradient = 0;
    let verticalGradient = 0;

    for (let cursor = 0; cursor < queue.length; cursor++) {
      const index = queue[cursor];
      const x = index % gridWidth;
      const y = Math.floor(index / gridWidth);
      if (gradientAxes[index] === "horizontal" || gradientAxes[index] === "both") horizontalGradient++;
      if (gradientAxes[index] === "vertical" || gradientAxes[index] === "both") verticalGradient++;
      component.push(index);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      for (const neighbor of [
        x > 0 ? index - 1 : -1,
        x + 1 < gridWidth ? index + 1 : -1,
        y > 0 ? index - gridWidth : -1,
        y + 1 < gridHeight ? index + gridWidth : -1
      ]) {
        if (neighbor < 0 || visited[neighbor] || !candidates[neighbor]) continue;
        visited[neighbor] = 1;
        queue.push(neighbor);
      }
    }

    const left = minX * step;
    const top = minY * step;
    const right = Math.min(width, (maxX + 1) * step);
    const bottom = Math.min(height, (maxY + 1) * step);
    const regionWidth = right - left;
    const regionHeight = bottom - top;
    const area = (component.length * step * step) / (width * height);
    if (area < 0.0015 || regionWidth < width * 0.025 || regionHeight < height * 0.025) continue;
    if (scaledLines.some(line =>
      left <= line.x1 && right >= line.x0 && top <= line.y1 && bottom >= line.y0
    )) continue;

    regions.push({
      x: left / width,
      y: top / height,
      width: regionWidth / width,
      height: regionHeight / height,
      area,
      gradient: horizontalGradient > verticalGradient
        ? {
          direction: "to right",
          from: colorHex(...cellColors[minY * gridWidth + minX]),
          to: colorHex(...cellColors[minY * gridWidth + maxX])
        }
        : verticalGradient
          ? {
            direction: "to bottom",
            from: colorHex(...cellColors[minY * gridWidth + minX]),
            to: colorHex(...cellColors[maxY * gridWidth + minX])
          }
          : undefined
    });
  }

  return regions
    .sort((first, second) => second.area - first.area)
    .slice(0, 24)
    .sort((first, second) => first.y - second.y || first.x - second.x);
}

export function analyzeImagePixels(imageData, sourceWidth, sourceHeight, lines = [], options = {}) {
  const { data, width, height } = imageData;
  if (!data || !width || !height) throw new Error("Canvas piksel verisi okunamadı.");
  const background = findEdgeBackground(data, width, height);
  const textStyles = new Map();
  for (const line of lines) {
    if (!line.bbox) continue;
    textStyles.set(line, estimateTextStyle(data, width, height, line, sourceWidth, sourceHeight));
  }
  const scaledLines = lines.map(line => ({ ...line, sourceWidth, sourceHeight }));
  return {
    background: colorHex(...background),
    regions: options.vectorArtwork ? [] : detectColorRegions(data, width, height, background),
    visualRegions: options.vectorArtwork ? [] : detectVisualRegions(data, width, height, scaledLines),
    textStyles,
    imageData
  };
}

export function isIconImage(width, height) {
  return width <= 320 && height <= 320;
}

export function normalizePaddleOcrItems(items) {
  if (!Array.isArray(items)) return [];
  return items.flatMap(item => {
    if (
      typeof item?.text !== "string" ||
      !item.text.trim() ||
      !Array.isArray(item.poly) ||
      !Number.isFinite(item.score)
    ) return [];
    const points = item.poly.filter(point =>
      Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])
    );
    if (points.length < 4) return [];
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const confidence = item.score <= 1 ? item.score * 100 : item.score;
    return [{
      text: item.text.trim(),
      confidence,
      bbox: {
        x0: Math.min(...xs),
        y0: Math.min(...ys),
        x1: Math.max(...xs),
        y1: Math.max(...ys)
      }
    }];
  });
}

export function filterReliableOcrLines(lines, minimumConfidence = 85) {
  return lines.filter(line => {
    const text = line.text?.trim();
    if (
      !text ||
      isIconLikeOcrText(text, line.bbox) ||
      !Number.isFinite(line.confidence) ||
      line.confidence < minimumConfidence
    ) return false;
    const characters = Array.from(text);
    return characters.length !== 1 &&
      /[a-zA-ZçğıöşüÇĞİÖŞÜ0-9]{2,}/.test(text);
  });
}

function joinOcrWords(words) {
  let text = "";
  for (const word of words) {
    const next = word.text.trim();
    if (!next) continue;
    const punctuationPrefix = /^[,.;:!?/)\]}]/.test(next);
    const punctuationSuffix = /[(\[{/]$/.test(text);
    if (text && !punctuationPrefix && !punctuationSuffix) text += " ";
    text += next;
  }
  return text;
}

function isOcrWordOrConnector(text) {
  return /[a-zA-ZçğıöşüÇĞİÖŞÜ0-9]{2,}/.test(text) || /^[/&+-]$/.test(text);
}

function isIconLikeOcrText(text, bbox) {
  if (/^[\p{N}\p{P}\p{S}\p{Z}_]+$/u.test(text) && !/^[/&+-]$/.test(text)) return true;
  const lettersOrDigitsOnly = /^[\p{L}\p{N}]+$/u.test(text);
  if (
    lettersOrDigitsOnly &&
    text.length <= 4 &&
    !/[aeıioöuüAEIİOÖUÜ]/.test(text)
  ) return true;

  if (bbox && /[\p{L}\p{N}]/u.test(text)) {
    const boxHeight = bbox.y1 - bbox.y0;
    if (boxHeight <= 0 || (bbox.x1 - bbox.x0) / boxHeight < 1.25) return true;
  }
  return false;
}

function findFirstInkPixelX(imageData, bbox, sourceWidth, sourceHeight, style) {
  if (!imageData?.data || !bbox) return null;
  const background = parseHexColor(style?.background);
  const ink = parseHexColor(style?.color);
  if (!background) return null;
  const scaleX = imageData.width / sourceWidth;
  const scaleY = imageData.height / sourceHeight;
  const x0 = bounded(Math.floor(bbox.x0 * scaleX), imageData.width - 1);
  const x1 = Math.max(x0 + 1, bounded(Math.ceil(bbox.x1 * scaleX), imageData.width));
  const y0 = bounded(Math.floor(bbox.y0 * scaleY), imageData.height - 1);
  const y1 = Math.max(y0 + 1, bounded(Math.ceil(bbox.y1 * scaleY), imageData.height));
  const requiredHits = Math.max(1, Math.ceil((y1 - y0) * 0.08));

  for (let x = x0; x < x1; x++) {
    let hits = 0;
    for (let y = y0; y < y1; y++) {
      const color = pixelAt(imageData.data, imageData.width, x, y);
      if (
        colorDistance(color, background) > 32 &&
        (!ink || colorDistance(color, ink) <= colorDistance(color, background))
      ) hits++;
    }
    if (hits >= requiredHits) return x / scaleX;
  }
  return null;
}

function hasDarkVerticalDivider(imageData, firstWord, secondWord) {
  if (!imageData?.data) return false;
  const { data, width, height } = imageData;
  const xStart = Math.max(0, Math.ceil(firstWord.bbox.x1));
  const xEnd = Math.min(width - 1, Math.floor(secondWord.bbox.x0));
  const yStart = Math.max(0, Math.ceil(Math.max(firstWord.bbox.y0, secondWord.bbox.y0)));
  const yEnd = Math.min(height - 1, Math.floor(Math.min(firstWord.bbox.y1, secondWord.bbox.y1)));
  if (xStart > xEnd || yStart > yEnd) return false;
  const sampleCount = yEnd - yStart + 1;
  if (sampleCount < 3) return false;

  for (let x = xStart; x <= xEnd; x++) {
    let darkPixels = 0;
    for (let y = yStart; y <= yEnd; y++) {
      const offset = (y * width + x) * 4;
      const luminance = data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114;
      if (data[offset + 3] >= 128 && luminance <= 100) darkPixels++;
    }
    if (darkPixels / sampleCount >= 0.65) return true;
  }
  return false;
}

export function filterReliableOcrWords(words, minimumConfidence = 85) {
  return words
    .filter(word =>
      typeof word.text === "string" &&
      isOcrWordOrConnector(word.text.trim()) &&
      !isIconLikeOcrText(word.text.trim(), word.bbox) &&
      word.bbox &&
      Number.isFinite(word.confidence) &&
      word.confidence >= minimumConfidence
    );
}

export function clusterOcrWords(words, minimumConfidence = 85, imageData) {
  const candidates = filterReliableOcrWords(words, minimumConfidence)
    .sort((first, second) =>
      ((first.bbox.y0 + first.bbox.y1) / 2) - ((second.bbox.y0 + second.bbox.y1) / 2) ||
      first.bbox.x0 - second.bbox.x0
    );
  const groups = [];

  for (const word of candidates) {
    const wordHeight = Math.max(1, word.bbox.y1 - word.bbox.y0);
    const wordCenter = (word.bbox.y0 + word.bbox.y1) / 2;
    let closestGroup;
    let closestDistance = Infinity;
    for (const group of groups) {
      const groupHeight = Math.max(1, group.bbox.y1 - group.bbox.y0);
      const groupCenter = (group.bbox.y0 + group.bbox.y1) / 2;
      const maxHeight = Math.max(wordHeight, groupHeight);
      const verticalDistance = Math.abs(wordCenter - groupCenter);
      const horizontalGap = word.bbox.x0 - group.bbox.x1;
      const dividerWord = group.words.reduce((rightmost, candidate) =>
        candidate.bbox.x1 > rightmost.bbox.x1 ? candidate : rightmost
      );
      if (
        verticalDistance > maxHeight * 0.65 ||
        horizontalGap > wordHeight * 0.6 ||
        hasDarkVerticalDivider(imageData, dividerWord, word)
      ) continue;
      if (verticalDistance < closestDistance) {
        closestGroup = group;
        closestDistance = verticalDistance;
      }
    }

    if (!closestGroup) {
      groups.push({
        words: [word],
        bbox: { ...word.bbox }
      });
      continue;
    }
    closestGroup.words.push(word);
    closestGroup.bbox.x0 = Math.min(closestGroup.bbox.x0, word.bbox.x0);
    closestGroup.bbox.y0 = Math.min(closestGroup.bbox.y0, word.bbox.y0);
    closestGroup.bbox.x1 = Math.max(closestGroup.bbox.x1, word.bbox.x1);
    closestGroup.bbox.y1 = Math.max(closestGroup.bbox.y1, word.bbox.y1);
  }

  return groups
    .map(group => {
      const orderedWords = group.words.sort((first, second) => first.bbox.x0 - second.bbox.x0);
      return {
        text: joinOcrWords(orderedWords),
        bbox: group.bbox,
        confidence: orderedWords.reduce((sum, word) => sum + word.confidence, 0) / orderedWords.length
      };
    })
    .filter(group => /[a-zA-ZçğıöşüÇĞİÖŞÜ0-9]{2,}/.test(group.text));
}

export function sliceImageRegions(source, regions, maxDataUrlLength = 2_500_000) {
  if (!source?.width || !source?.height || typeof document === "undefined") {
    throw new Error("Görsel kırpmak için geçerli bir tarayıcı canvas kaynağı gerekli.");
  }
  const slices = [];
  let omitted = 0;
  let totalLength = 0;
  for (const region of regions) {
    const x = bounded(Math.floor(region.x * source.width), source.width - 1);
    const y = bounded(Math.floor(region.y * source.height), source.height - 1);
    const sourceWidth = Math.max(1, Math.min(source.width - x, Math.ceil(region.width * source.width)));
    const sourceHeight = Math.max(1, Math.min(source.height - y, Math.ceil(region.height * source.height)));
    const scale = Math.min(1, 1600 / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Görsel kırpımı için Canvas 2D kullanılamıyor.");
    context.drawImage(source, x, y, sourceWidth, sourceHeight, 0, 0, width, height);
    const src = canvas.toDataURL("image/png");
    if (totalLength + src.length > maxDataUrlLength) {
      omitted++;
      continue;
    }
    totalLength += src.length;
    slices.push({
      x: x / source.width,
      y: y / source.height,
      width: sourceWidth / source.width,
      height: sourceHeight / source.height,
      src
    });
  }
  return { slices, omitted };
}

export function maskOcrTextForVector(imageData, lines, textStyles, sourceWidth, sourceHeight) {
  const { width, height } = imageData;
  const data = new Uint8ClampedArray(imageData.data);
  for (const line of lines) {
    if (!Number.isFinite(line.confidence) || line.confidence < 82) continue;
    if (!line.bbox) continue;
    const style = textStyles?.get(line);
    const scaleX = width / sourceWidth;
    const scaleY = height / sourceHeight;
    const x0 = bounded(Math.floor(line.bbox.x0 * scaleX), width);
    const y0 = bounded(Math.floor(line.bbox.y0 * scaleY), height);
    const x1 = bounded(Math.ceil(line.bbox.x1 * scaleX), width);
    const y1 = bounded(Math.ceil(line.bbox.y1 * scaleY), height);
    if (x1 <= x0 || y1 <= y0) continue;

    const ringColors = [];
    for (let y = Math.max(0, y0 - 2); y < Math.min(height, y1 + 2); y++) {
      for (let x = Math.max(0, x0 - 2); x < Math.min(width, x1 + 2); x++) {
        if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
        const offset = (y * width + x) * 4;
        if (data[offset + 3] >= 128) {
          ringColors.push([data[offset], data[offset + 1], data[offset + 2]]);
        }
      }
    }
    const ringBuckets = new Map();
    for (const color of ringColors) {
      const key = quantizedColor(...color);
      const bucket = ringBuckets.get(key) || [];
      bucket.push(color);
      ringBuckets.set(key, bucket);
    }
    const modeColors = [...ringBuckets.values()].sort((first, second) => second.length - first.length)[0] || [];
    const background = modeColors.length
      ? medianColor(modeColors)
      : parseHexColor(style?.background);
    if (!background) continue;
    const ink = parseHexColor(style?.color);
    const inkContrast = ink ? colorDistance(ink, background) : 0;
    const minimumInkDistance = ink ? Math.max(12, inkContrast * 0.08) : 48;

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const offset = (y * width + x) * 4;
        const color = [data[offset], data[offset + 1], data[offset + 2]];
        const backgroundDistance = colorDistance(color, background);
        if (backgroundDistance < minimumInkDistance) continue;
        if (ink ? !followsInkColorRamp(color, background, ink) : backgroundDistance < 48) continue;
        data[offset] = background[0];
        data[offset + 1] = background[1];
        data[offset + 2] = background[2];
      }
    }
  }
  return { width, height, data };
}

export function quantizeImageForVector(imageData, backgroundColor) {
  const { width, height } = imageData;
  const data = new Uint8ClampedArray(imageData.data);
  const background = parseHexColor(backgroundColor) || [255, 255, 255];
  const buckets = new Map();
  let foregroundPixels = 0;

  for (let offset = 0; offset < data.length; offset += 4) {
    const color = [data[offset], data[offset + 1], data[offset + 2]];
    if (data[offset + 3] < 128 || colorDistance(color, background) <= 54) continue;
    const key = color.map(channel => Math.floor(channel / 32)).join(",");
    const bucket = buckets.get(key) || { count: 0, total: [0, 0, 0] };
    bucket.count++;
    bucket.total[0] += color[0];
    bucket.total[1] += color[1];
    bucket.total[2] += color[2];
    buckets.set(key, bucket);
    foregroundPixels++;
  }

  const minimumBucketSize = Math.max(2, Math.ceil(foregroundPixels * 0.001));
  const palette = [...buckets.values()]
    .filter(bucket => bucket.count >= minimumBucketSize)
    .sort((first, second) => second.count - first.count)
    .slice(0, 7)
    .map(bucket => bucket.total.map(channel => Math.round(channel / bucket.count)));
  if (!palette.length && buckets.size) {
    const dominant = [...buckets.values()].sort((first, second) => second.count - first.count)[0];
    palette.push(dominant.total.map(channel => Math.round(channel / dominant.count)));
  }

  for (let offset = 0; offset < data.length; offset += 4) {
    const color = [data[offset], data[offset + 1], data[offset + 2]];
    if (data[offset + 3] < 128 || colorDistance(color, background) <= 54) {
      data[offset] = background[0];
      data[offset + 1] = background[1];
      data[offset + 2] = background[2];
      data[offset + 3] = 255;
      continue;
    }

    let nearest = background;
    let nearestDistance = colorDistance(color, background);
    for (const candidate of palette) {
      const distance = colorDistance(color, candidate);
      if (distance >= nearestDistance) continue;
      nearest = candidate;
      nearestDistance = distance;
    }
    data[offset] = nearest[0];
    data[offset + 1] = nearest[1];
    data[offset + 2] = nearest[2];
    data[offset + 3] = 255;
  }
  return { width, height, data };
}

function thresholdImageData(imageData) {
  const { width, height } = imageData;
  const data = new Uint8ClampedArray(imageData.data);
  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = data[offset + 3] / 255;
    const red = data[offset] * alpha + 255 * (1 - alpha);
    const green = data[offset + 1] * alpha + 255 * (1 - alpha);
    const blue = data[offset + 2] * alpha + 255 * (1 - alpha);
    const brightness = red * 0.2126 + green * 0.7152 + blue * 0.0722;
    const thresholdColor = brightness < 160 ? 17 : 255;
    data[offset] = thresholdColor;
    data[offset + 1] = thresholdColor;
    data[offset + 2] = thresholdColor;
    data[offset + 3] = 255;
  }
  return { width, height, data };
}

function flattenImageDataOnWhite(imageData) {
  const { width, height } = imageData;
  const data = new Uint8ClampedArray(imageData.data);
  for (let offset = 0; offset < data.length; offset += 4) {
    const alpha = data[offset + 3] / 255;
    data[offset] = data[offset] * alpha + 255 * (1 - alpha);
    data[offset + 1] = data[offset + 1] * alpha + 255 * (1 - alpha);
    data[offset + 2] = data[offset + 2] * alpha + 255 * (1 - alpha);
    data[offset + 3] = 255;
  }
  return { width, height, data };
}

function removeSmallForegroundComponents(imageData) {
  const { width, height, data } = imageData;
  const visited = new Uint8Array(width * height);
  const minimumSize = 16;
  for (let start = 0; start < visited.length; start++) {
    if (visited[start]) continue;
    const startOffset = start * 4;
    if (data[startOffset] >= 128) continue;
    const stack = [start];
    const component = [];
    visited[start] = 1;
    let size = 0;

    while (stack.length) {
      const index = stack.pop();
      const x = index % width;
      const y = Math.floor(index / width);
      size++;
      if (size < minimumSize) component.push(index);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nextX = x + dx;
          const nextY = y + dy;
          if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
          const next = nextY * width + nextX;
          if (visited[next] || data[next * 4] >= 128) continue;
          visited[next] = 1;
          stack.push(next);
        }
      }
    }

    if (size < minimumSize) {
      for (const index of component) {
        const offset = index * 4;
        data[offset] = 255;
        data[offset + 1] = 255;
        data[offset + 2] = 255;
        data[offset + 3] = 255;
      }
    }
  }
  return imageData;
}

export function preparePotraceCanvas(imageData) {
  if (typeof document === "undefined") {
    throw new Error("Potrace için tarayıcı Canvas API'si gerekli.");
  }
  const cleaned = flattenImageDataOnWhite(imageData);
  const sourceCanvas = document.createElement("canvas");
  sourceCanvas.width = cleaned.width;
  sourceCanvas.height = cleaned.height;
  const sourceContext = sourceCanvas.getContext("2d");
  if (!sourceContext) throw new Error("Potrace kaynağı için Canvas 2D kullanılamıyor.");
  const sourcePixels = sourceContext.createImageData(cleaned.width, cleaned.height);
  sourcePixels.data.set(cleaned.data);
  sourceContext.putImageData(sourcePixels, 0, 0);

  const scale = 8;
  const canvas = document.createElement("canvas");
  canvas.width = cleaned.width * scale;
  canvas.height = cleaned.height * scale;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Potrace görselini hazırlamak için Canvas 2D kullanılamıyor.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.filter = "blur(2px)";
  context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);

  const thresholded = thresholdImageData(context.getImageData(0, 0, canvas.width, canvas.height));
  const finalPixels = removeSmallForegroundComponents(thresholded);
  const output = context.createImageData(canvas.width, canvas.height);
  output.data.set(finalPixels.data);
  context.putImageData(output, 0, 0);
  return canvas;
}

export async function traceImageSvg(potrace, imageBitmapSource) {
  if (typeof potrace !== "function") {
    throw new Error("Potrace WASM API kullanılamıyor.");
  }
  const svg = await potrace(imageBitmapSource, {
    turdsize: 10,
    turnpolicy: 4,
    alphamax: 1.2,
    opticurve: 1,
    opttolerance: 0.2,
    pathonly: false,
    extractcolors: false,
    posterizelevel: 2,
    posterizationalgorithm: 0
  });
  if (typeof svg !== "string" || !/<svg(?:\s|>)/i.test(svg) || !/<\/svg>/i.test(svg)) {
    throw new Error("Potrace geçerli bir SVG üretemedi.");
  }
  return svg;
}

function findTextContainerBounds(imageData, bbox, sourceWidth, sourceHeight) {
  if (!imageData?.data || !bbox || !sourceWidth || !sourceHeight) return null;
  const { data, width, height } = imageData;
  const scaleX = width / sourceWidth;
  const scaleY = height / sourceHeight;
  const x0 = bounded(Math.floor(bbox.x0 * scaleX), width);
  const x1 = bounded(Math.ceil(bbox.x1 * scaleX), width);
  const y0 = bounded(Math.floor(bbox.y0 * scaleY), height);
  const y1 = bounded(Math.ceil(bbox.y1 * scaleY), height);
  const textHeight = Math.max(1, y1 - y0);
  const verticalPadding = Math.max(2, Math.round(textHeight * 0.35));
  const verticalStart = Math.max(0, y0 - verticalPadding);
  const verticalEnd = Math.min(height - 1, y1 + verticalPadding);
  const horizontalSearch = Math.min(320, Math.max(30, Math.round(textHeight * 12)));
  const horizontalSearchY = Math.min(height, Math.max(60, Math.round(textHeight * 12)));

  const isDark = (x, y) => {
    const offset = (y * width + x) * 4;
    return data[offset + 3] >= 128 &&
      data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114 <= 100;
  };
  const verticalCoverage = x => {
    let darkPixels = 0;
    const total = verticalEnd - verticalStart + 1;
    for (let y = verticalStart; y <= verticalEnd; y++) {
      if (isDark(x, y)) darkPixels++;
    }
    return total ? darkPixels / total : 0;
  };
  let left = null;
  for (let x = x0 - 1; x >= Math.max(0, x0 - horizontalSearch); x--) {
    if (verticalCoverage(x) >= 0.65) {
      left = x;
      break;
    }
  }
  let right = null;
  for (let x = x1; x < Math.min(width, x1 + horizontalSearch); x++) {
    if (verticalCoverage(x) >= 0.65) {
      right = x;
      break;
    }
  }
  if (left === null || right === null || right - left < x1 - x0) return null;

  const horizontalCoverage = y => {
    let darkPixels = 0;
    for (let x = left; x <= right; x++) {
      if (isDark(x, y)) darkPixels++;
    }
    return darkPixels / (right - left + 1);
  };
  let top = null;
  for (let y = y0 - 1; y >= Math.max(0, y0 - horizontalSearchY); y--) {
    if (horizontalCoverage(y) >= 0.65) {
      top = y;
      break;
    }
  }
  let bottom = null;
  for (let y = y1; y < Math.min(height, y1 + horizontalSearchY); y++) {
    if (horizontalCoverage(y) >= 0.65) {
      bottom = y;
      break;
    }
  }
  if (top === null || bottom === null || bottom - top < textHeight * 1.5) return null;

  return {
    left: left / scaleX,
    right: right / scaleX,
    top: top / scaleY,
    bottom: bottom / scaleY
  };
}

export function buildImageHtml(lines, width, height, analysis = {}) {
  const imageWidth = Math.max(1, Number(width) || 1);
  const imageHeight = Math.max(1, Number(height) || 1);
  const useVectorArtwork = Boolean(analysis.useVectorArtwork || analysis.vectorSvg);
  const vectorLayer = analysis.vectorSvg
    ? `<div class="vector-art" aria-hidden="true">${analysis.vectorSvg}</div>`
    : analysis.artworkFallback
      ? `<img class="artwork-fallback" aria-hidden="true" alt="" draggable="false" src="${escapeHtml(analysis.artworkFallback)}">`
      : analysis.photoBase
        ? `<img class="photo-base" aria-hidden="true" alt="" draggable="false" src="${escapeHtml(analysis.photoBase)}">`
        : "";
  const regions = (useVectorArtwork ? [] : analysis.regions || []).map(region =>
    `<div class="color-region" aria-hidden="true" style="--x:${region.x * 100}%;--y:${region.y * 100}%;--w:${region.width * 100}%;--h:${region.height * 100}%;--region-color:${region.color};--radius:${region.radius * 100}cqw;--region-shadow:${region.shadow || "none"}"></div>`
  );
  const visualSlices = (useVectorArtwork ? [] : analysis.visualSlices || []).map(slice =>
    `<img class="visual-slice" alt="" draggable="false" src="${escapeHtml(slice.src)}" style="--x:${slice.x * 100}%;--y:${slice.y * 100}%;--w:${slice.width * 100}%;--h:${slice.height * 100}%">`
  );
  const gradientRegions = (useVectorArtwork ? [] : analysis.visualRegions || [])
    .filter(region => region.gradient)
    .map(region =>
      `<div class="color-region detected-gradient" aria-hidden="true" style="--x:${region.x * 100}%;--y:${region.y * 100}%;--w:${region.width * 100}%;--h:${region.height * 100}%;--radius:0px;--region-gradient:linear-gradient(${region.gradient.direction},${region.gradient.from},${region.gradient.to})"></div>`
    );
  const textRows = [];
  const textEntries = (analysis.artworkFallback ? [] : lines)
    .filter(line =>
      typeof line.text === "string" &&
      line.text.trim() &&
      line.bbox &&
      Number.isFinite(line.confidence) &&
      line.confidence >= 82
    )
    .map(line => {
      const text = line.text.trim();
      const container = findTextContainerBounds(
        analysis.imageData,
        line.bbox,
        imageWidth,
        imageHeight
      );
      const inkX = findFirstInkPixelX(
        analysis.imageData,
        line.bbox,
        imageWidth,
        imageHeight,
        analysis.textStyles?.get(line)
      );
      const x = Math.max(
        inkX ?? bounded(line.bbox.x0, imageWidth),
        container ? container.left + 4 : 0
      );
      const y = bounded(line.bbox.y0, imageHeight);
      const blockWidth = Math.max(0, bounded(line.bbox.x1, imageWidth) - x);
      const blockHeight = Math.max(0, bounded(line.bbox.y1, imageHeight) - y);
      const fontSize = Math.min(
        blockHeight * 0.72,
        (blockWidth / Math.max(1, text.length)) * 1.65
      );
      return {
        line,
        text,
        x,
        y,
        blockWidth,
        blockHeight,
        fontSize,
        container
      };
    });
  textEntries.sort((first, second) =>
    (first.y + first.blockHeight / 2) - (second.y + second.blockHeight / 2) ||
    first.x - second.x
  );
  for (const entry of textEntries) {
    const centerY = entry.y + entry.blockHeight / 2;
    const row = textRows.find(candidate =>
      Math.abs(centerY - candidate.centerY) <=
      Math.max(entry.blockHeight, candidate.height) * 0.65
    );
    if (row) {
      row.entries.push(entry);
      row.top = Math.min(row.top, entry.y);
      row.bottom = Math.max(row.bottom, entry.y + entry.blockHeight);
      row.centerY = (row.top + row.bottom) / 2;
      row.height = row.bottom - row.top;
    } else {
      textRows.push({
        entries: [entry],
        top: entry.y,
        bottom: entry.y + entry.blockHeight,
        centerY,
        height: entry.blockHeight
      });
    }
  }
  const textBlocks = textRows
    .sort((first, second) => first.centerY - second.centerY)
    .flatMap(row => {
      row.entries.sort((first, second) => first.x - second.x);
      const previousRights = new Map();
      return row.entries.map(entry => {
        const containerKey = entry.container
          ? `${entry.container.left}:${entry.container.right}:${entry.container.top}:${entry.container.bottom}`
          : "unboxed";
        const previousRight = previousRights.get(containerKey) ?? -Infinity;
        const x = Math.max(entry.x, previousRight + (Number.isFinite(previousRight) ? 6 : 0));
        const availableWidth = Math.max(0, Math.min(
          imageWidth - x,
          entry.container ? entry.container.right - x - 4 : imageWidth - x
        ));
        const containerWidth = entry.container
          ? Math.max(0, entry.container.right - x - 4)
          : null;
        const fontSize = Math.min(
          entry.fontSize,
          entry.container
            ? entry.fontSize
            : availableWidth / (Math.max(1, entry.text.length) * 0.58)
        );
        const fontSizeCqw = (fontSize / imageWidth) * 100;
        const estimatedWidth = entry.container
          ? Math.min(availableWidth, entry.text.length * fontSize * 0.58)
          : entry.text.length * fontSize * 0.58;
        previousRights.set(containerKey, x + estimatedWidth);
        const textStyle = analysis.textStyles?.get(entry.line) || { color: "#172033", bold: false };
        const className = entry.container ? "text-block in-container" : "text-block";
        const containerStyle = entry.container
          ? `--container-width:${(containerWidth / imageWidth) * 100}%;`
          : "";
        return `<span class="${className}" style="--x:${(x / imageWidth) * 100}%;--y:${(entry.y / imageHeight) * 100}%;--w:${(entry.blockWidth / imageWidth) * 100}%;--h:${(entry.blockHeight / imageHeight) * 100}%;${containerStyle}--font-size:${fontSizeCqw}cqw;--text-color:${textStyle.color};--font-weight:${textStyle.bold ? 700 : 400}">${escapeHtml(entry.text)}</span>`;
      });
    });

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Görselden oluşturulan arayüz</title>
  <style>
    * { box-sizing: border-box; }
    body { min-height: 100vh; margin: 0; padding: 24px; background: ${analysis.background || "#e9edf3"}; color: #172033; font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif; }
    .page { display: grid; min-height: calc(100vh - 48px); place-items: center; }
    .canvas { position: relative; container-type: inline-size; width: min(100%, 1100px); aspect-ratio: ${imageWidth} / ${imageHeight}; overflow: hidden; background: ${analysis.background || "#fff"}; }
    .vector-art { position: absolute; z-index: 1; inset: 0; overflow: hidden; pointer-events: none; }
    .vector-art svg { display: block; width: 100%; height: 100%; }
    .artwork-fallback { position: absolute; z-index: 1; inset: 0; width: 100%; height: 100%; object-fit: fill; pointer-events: none; }
    .photo-base { position: absolute; z-index: 1; inset: 0; width: 100%; height: 100%; object-fit: fill; pointer-events: none; }
    .color-region { position: absolute; z-index: 1; left: var(--x); top: var(--y); width: var(--w); height: var(--h); border-radius: var(--radius); background: var(--region-gradient, var(--region-color)); box-shadow: var(--region-shadow, none); }
    .visual-slice { position: absolute; z-index: 2; left: var(--x); top: var(--y); width: var(--w); height: var(--h); object-fit: fill; }
    .text-block { position: absolute; z-index: 3; left: var(--x); top: var(--y); width: max-content; min-width: var(--w); max-width: calc(var(--w) + 4px); height: var(--h); display: flex; align-items: center; overflow: visible; background: transparent; color: var(--text-color); font-size: var(--font-size); font-weight: var(--font-weight); line-height: 1.15; white-space: nowrap; }
    .text-block.in-container { min-width: 0; max-width: var(--container-width); white-space: normal; overflow-wrap: break-word; }
    @media (max-width: 600px) { body { padding: 12px; } .page { min-height: calc(100vh - 24px); } }
  </style>
</head>
<body>
  <main class="page">
    <section class="canvas" aria-label="Canvas piksel analizi ve OCR ile oluşturulan arayüz">
      ${vectorLayer}
      ${regions.join("\n      ")}
      ${gradientRegions.join("\n      ")}
      ${visualSlices.join("\n      ")}
      ${textBlocks.join("\n      ")}
    </section>
  </main>
</body>
</html>
`;
}
