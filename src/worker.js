const OPEN_VSX = "https://open-vsx.org";
const MAX_EXTENSION_BYTES = 25 * 1024 * 1024;
const extensionPart = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
const versionPart = /^[a-zA-Z0-9][a-zA-Z0-9.+_-]{0,79}$/;

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}

async function searchExtensions(url) {
  const query = (url.searchParams.get("query") || "").trim();
  if (query.length < 2 || query.length > 100) {
    return jsonResponse({ error: "Arama metni 2-100 karakter olmalıdır." }, 400);
  }
  const upstreamUrl = new URL("/api/-/search", OPEN_VSX);
  upstreamUrl.searchParams.set("query", query);
  upstreamUrl.searchParams.set("size", "25");
  const response = await fetch(upstreamUrl, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000)
  });
  if (!response.ok) return jsonResponse({ error: `Open VSX HTTP ${response.status}` }, 502);
  const result = await response.json();
  const extensions = Array.isArray(result.extensions) ? result.extensions.slice(0, 25) : [];
  const boundedText = (value, limit) => typeof value === "string" ? value.slice(0, limit) : "";
  const safeExtensions = extensions.flatMap(extension => {
    if (!extension || !extensionPart.test(extension.namespace || "") ||
      !extensionPart.test(extension.name || "") || !versionPart.test(extension.version || "")) return [];
    return [{
      namespace: extension.namespace,
      name: extension.name,
      version: extension.version,
      displayName: boundedText(extension.displayName, 200),
      description: boundedText(extension.description, 1000),
      downloadCount: Number.isFinite(extension.downloadCount) ? extension.downloadCount : 0
    }];
  });
  return jsonResponse({ extensions: safeExtensions }, 200, { "Cache-Control": "public, max-age=60" });
}

async function downloadExtension(url) {
  const namespace = url.searchParams.get("namespace") || "";
  const name = url.searchParams.get("name") || "";
  const version = url.searchParams.get("version") || "";
  if (!extensionPart.test(namespace) || !extensionPart.test(name) || !versionPart.test(version)) {
    return jsonResponse({ error: "Uzantı bilgileri geçersiz." }, 400);
  }
  const filename = `${namespace}.${name}-${version}.vsix`;
  const upstreamUrl = new URL(
    `/api/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}/${encodeURIComponent(version)}/file/${encodeURIComponent(filename)}`,
    OPEN_VSX
  );
  const upstream = await fetch(upstreamUrl, {
    signal: AbortSignal.timeout(20_000),
    redirect: "follow"
  });
  if (!upstream.ok || !upstream.body) {
    return jsonResponse({ error: `Open VSX indirmesi başarısız oldu (HTTP ${upstream.status}).` }, 502);
  }
  const length = Number(upstream.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_EXTENSION_BYTES) {
    return jsonResponse({ error: "Uzantı dosyası 25 MB sınırını aşıyor." }, 413);
  }
  let bytes = 0;
  const boundedBody = upstream.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > MAX_EXTENSION_BYTES) {
        controller.error(new Error("Uzantı dosyası 25 MB sınırını aşıyor."));
        return;
      }
      controller.enqueue(chunk);
    }
  }));
  return new Response(boundedBody, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename.replace(/["\\]/g, "")}"`,
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/extensions/")) {
      if (request.method !== "GET") return jsonResponse({ error: "Yalnızca GET desteklenir." }, 405);
      try {
        if (url.pathname === "/api/extensions/search") return await searchExtensions(url);
        if (url.pathname === "/api/extensions/download") return await downloadExtension(url);
        return jsonResponse({ error: "API rotası bulunamadı." }, 404);
      } catch (error) {
        return jsonResponse({ error: error.message || "Open VSX isteği başarısız oldu." }, 502);
      }
    }
    const response = await env.ASSETS.fetch(request);
    if (!response.headers.get("content-type")?.includes("text/html")) return response;
    const headers = new Headers(response.headers);
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
    headers.set("Cross-Origin-Embedder-Policy", "require-corp");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
};
