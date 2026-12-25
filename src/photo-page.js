const MAX_PHOTOS = 8;
const MAX_SOURCE_EDGE = 1600;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const toHex = rgb =>
  "#" + rgb.map(value => Math.round(value).toString(16).padStart(2, "0")).join("");

const mix = (rgb, target, amount) => rgb.map(value => value * (1 - amount) + target * amount);

function luminance(rgb) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
    const channel = rgb[index] / 255;
    return sum + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  }, 0);
}

function readPalette(canvas) {
  const sample = document.createElement("canvas");
  sample.width = sample.height = 40;
  const context = sample.getContext("2d", { willReadFrequently: true });
  context.drawImage(canvas, 0, 0, 40, 40);
  const { data } = context.getImageData(0, 0, 40, 40);
  const buckets = new Map();
  for (let index = 0; index < data.length; index += 4) {
    const key = `${data[index] >> 5},${data[index + 1] >> 5},${data[index + 2] >> 5}`;
    const entry = buckets.get(key) || [0, 0, 0, 0];
    for (let channel = 0; channel < 3; channel++) entry[channel] += data[index + channel];
    entry[3] += 1;
    buckets.set(key, entry);
  }
  const swatches = [...buckets.values()].map(entry => [
    entry[0] / entry[3],
    entry[1] / entry[3],
    entry[2] / entry[3],
    entry[3]
  ]);
  const weight = swatch =>
    (Math.max(swatch[0], swatch[1], swatch[2]) - Math.min(swatch[0], swatch[1], swatch[2])) *
    Math.sqrt(swatch[3]);
  const ranked = [...swatches].sort((a, b) => weight(b) - weight(a));
  return { base: ranked[0] || [90, 96, 110], all: ranked.slice(0, 5) };
}

function buildTheme(base) {
  let accent = [...base];
  while (1.02 / (luminance(accent) + 0.05) < 4.5) accent = mix(accent, 0, 0.08);
  return {
    accent: toHex(accent),
    ink: toHex(mix(base, 0, 0.82)),
    paper: toHex(mix(base, 255, 0.95)),
    tint: toHex(mix(base, 255, 0.86)),
    deep: toHex(mix(base, 0, 0.62))
  };
}

async function preparePhoto(file) {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} bir görsel dosyası değil.`);
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} 25 MB sınırını aşıyor.`);
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SOURCE_EDGE / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL("image/jpeg", 0.82);
    const palette = readPalette(canvas);
    canvas.width = canvas.height = 0;
    return { src, palette, name: file.name };
  } finally {
    URL.revokeObjectURL(url);
    image.src = "";
  }
}

const frame = photo =>
  `<figure><img src="${photo.src}" alt="" loading="lazy" decoding="async"></figure>`;

function layoutFor(count) {
  if (count === 1) {
    return {
      css: `main{min-height:100vh;display:grid;place-items:center;padding:clamp(14px,4vw,60px)}
figure{margin:0;width:min(1120px,100%);background:var(--paper);padding:clamp(10px,1.6vw,20px);border-top:6px solid var(--accent);box-shadow:0 40px 90px -50px rgba(0,0,0,.7)}
img{display:block;width:100%;max-height:80vh;object-fit:contain}`,
      body: photos => photos.map(frame).join("")
    };
  }
  if (count === 2) {
    return {
      css: `main{min-height:100vh;display:grid;grid-template-columns:1fr 1fr;gap:clamp(8px,1.4vw,18px);padding:clamp(8px,1.4vw,18px)}
figure{margin:0;overflow:hidden;background:var(--paper)}img{display:block;width:100%;height:100%;object-fit:cover}
@media(max-width:640px){main{grid-template-columns:1fr;grid-auto-rows:minmax(45vh,auto)}}`,
      body: photos => photos.map(frame).join("")
    };
  }
  if (count <= 4) {
    return {
      css: `main{min-height:100vh;display:grid;grid-template-columns:repeat(2,1fr);gap:clamp(8px,1.4vw,18px);padding:clamp(8px,1.4vw,18px)}
figure{margin:0;overflow:hidden;background:var(--paper)}img{display:block;width:100%;height:100%;object-fit:cover}
@media(max-width:520px){main{grid-template-columns:1fr}}`,
      body: photos => photos.map(frame).join("")
    };
  }
  return {
    css: `main{min-height:100vh;padding:clamp(8px,2vw,26px);columns:3 240px;column-gap:clamp(8px,1.2vw,18px)}
figure{margin:0 0 clamp(8px,1.2vw,18px);break-inside:avoid;overflow:hidden;background:var(--paper)}
img{display:block;width:100%;height:auto}`,
    body: photos => photos.map(frame).join("")
  };
}

export async function buildPhotoPageHtml(files) {
  const source = [...files].filter(file => file && file.type.startsWith("image/")).slice(0, MAX_PHOTOS);
  if (!source.length) throw new Error("Görsel dosyası bulunamadı.");
  const photos = [];
  const failures = [];
  for (const file of source) {
    try {
      photos.push(await preparePhoto(file));
    } catch (error) {
      failures.push(error.message);
    }
  }
  if (!photos.length) throw new Error(failures[0] || "Fotoğraf açılamadı.");
  const theme = buildTheme(photos[0].palette.base);
  const layout = layoutFor(photos.length);
  const html = `<!DOCTYPE html>
<html lang="tr"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="${theme.tint}">
<title>Fotoğraf</title>
<style>
:root{--ink:${theme.ink};--paper:${theme.paper};--accent:${theme.accent};--tint:${theme.tint}}
*{box-sizing:border-box;margin:0}
body{background:var(--tint);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
${layout.css}
</style></head>
<body><main>${layout.body(photos)}</main></body></html>`;
  return { html, count: photos.length, failures };
}

export { MAX_PHOTOS };
