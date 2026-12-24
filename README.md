# CodeRun

CodeRun is a Vite app deployed as a Cloudflare Worker with static assets.

## Deploy with Cloudflare Workers

1. Connect this GitHub repository to a Worker in the Cloudflare dashboard.
2. Set the root directory to `/`.
3. Set the build command to `npm run build`.
4. Set the deploy command to `npx wrangler deploy --assets ./dist`.
5. Add `CLOUDFLARE_API_TOKEN` as a secret build environment variable. Create a token for the target account with **Workers Scripts: Edit** permission; do not commit or share the token.
6. The included `.nvmrc` selects Node.js 22 for the build.

`wrangler.jsonc` publishes the `dist` directory as static assets. To deploy from a
terminal after installing and authenticating Wrangler, run:

```sh
npm ci
npm run build
npx wrangler deploy --assets ./dist
```

For local development, run `npm ci` and then `npm run dev`.

## Multi-file projects

Use **Çoklu proje** to add files, folders, and multiple ZIP archives to one
project. Choose **ZIP oluştur ve çalıştır** to combine the queued contents into
a single ZIP, load it in the file explorer, and run its HTML entry page or a supported source file. Imported
ZIPs appear as expandable archive groups in the file explorer; their files keep
their relative paths, show type badges, and can be opened individually. Opening
an archive file selects **ZIP Projesi** automatically; the language menu can
also select it manually. HTML entry pages are previewed, supported source files
are sent with their companion files to Piston, and Node projects with
`package.json` run in the WebContainer. Unknown text files are offered to the
TensorFlow.js language detector. New archives are added without removing older
ones; use the ZIP's adjacent × button to delete just that archive, or the
sidebar trash button to remove all workspace files. Duplicate paths use the
last-added file.

## Code execution

The **Node.js terminalini başlat** button starts a browser-based Node.js shell
using StackBlitz WebContainers. It mounts workspace files and accepts interactive
`npm install`, `node`, and other shell commands. WebContainers require HTTPS (or
localhost) and cross-origin isolation headers. They use StackBlitz-hosted
services; review StackBlitz's terms before use.

Supported non-Node runtimes send source code to the Piston execute API. The
public Piston API currently requires whitelist access. Use an approved endpoint
or a self-hosted Piston instance and set `VITE_PISTON_API_URL` to its
`/api/v2/piston/execute` URL in the build environment. Source code is sent to
that endpoint when **Çalıştır** is used.

## Language detection and TensorFlow.js

Pasting at least 20 characters of source code into the Monaco editor lazily loads
the TensorFlow.js backend and the VS Code language-detection model. The selected
language changes when the model reports a supported language with sufficient
confidence. WebGL is preferred; CPU is used when WebGL is unavailable. The
JavaScript/HTML preview also exposes TensorFlow.js as `tf` using the pinned
jsDelivr script, loaded only when the preview runs.

Before running code, CodeRun checks for a few recognizable infinite-loop and
very-large-allocation patterns and prints yellow warnings. This is a lightweight
heuristic, not a security analysis or execution limit.

## Editor suggestions

The editor shows word completions and built-in code templates while typing in
JavaScript, TypeScript, Python, C, C++, C#, Java, Go, Rust, PHP, Ruby, HTML, CSS,
SQL, JSON, and YAML. Press **Ctrl+Space** to open suggestions manually; use
**Enter** or **Tab** to accept one. These are local editor completions, not
AI-generated predictions.

Use the × beside a file in the sidebar to remove it. CodeRun asks for
confirmation before deleting the file from the saved workspace.

## Formatting, Markdown, and tests

Use the editor's format icon for Prettier formatting in JavaScript, TypeScript,
HTML, CSS, JSON, Markdown, YAML, and GraphQL files. Markdown previews are
rendered with markdown-it and sanitized with DOMPurify. Sidebar file icons use
the official VS Code Codicons font.

The beaker button in the terminal runs Vitest for the active Node project. The
project must contain `package.json` and at least one `*.test.*` or `*.spec.*`
file. If Vitest is not already a project dependency, CodeRun installs it into
the WebContainer without adding it to `package.json`. Tests execute project
code, so run them only for ZIPs you trust.

Use **Resim Yükle** to analyze image pixels in a browser canvas and run
Tesseract.js OCR, then create a single `index.html` with embedded CSS, sampled
background color, positioned high-confidence text blocks, and a smoothed
Potrace WASM SVG artwork layer. OCR text pixels are replaced with their
estimated local background before tracing, avoiding duplicate text and coarse
grid/crop overlays in vector mode. Near-background and antialiased colors are
flattened against white, enlarged 8x, blurred, and thresholded to black and
white before Bezier tracing. Tiny foreground components are removed. If the
SVG exceeds the size limit, one full-image PNG is used instead of grid
fragments. Results below 85% confidence and isolated single-character OCR are
ignored. Tesseract.js and Potrace WASM are loaded on demand; the first OCR
request also downloads Turkish and English recognition data. The result is a
browser-side visual approximation; arbitrary screenshots cannot be converted
to perfectly equivalent editable HTML by OCR and pixel heuristics alone.

Codicons are from Microsoft Visual Studio Code and are licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Environment variables

Use the **Env** button to apply name/value pairs for the current browser tab.
Values are kept in memory only and are not written to workspace storage or
shared project URLs. JavaScript and HTML preview code can read them through
`process.env.NAME` or `globalThis.__CODERUN_ENV__.NAME`; preview code can also
send them over the network, so only use trusted code with secrets.

The public Piston API does not provide per-run environment variables. When
variables are set, CodeRun blocks Piston execution rather than silently
discarding or transmitting them. The Env panel does not configure Cloudflare
Worker deployment secrets; manage those separately in Cloudflare.

## Open VSX and VSIX files

The Extensions panel searches Open VSX through the Worker's fixed
`/api/extensions/search` route and downloads packages through
`/api/extensions/download`. These endpoints only contact `open-vsx.org`; they
do not accept arbitrary proxy URLs. The panel can also inspect a local `.vsix`
file. It applies supported JSON themes and snippets only. Extension JavaScript,
commands, language servers, and grammars are not activated or executed in the
browser.