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

## Code execution

Python, C++, Java, Go, and TypeScript execution sends source code to the Piston
execute API. The public Piston API currently requires whitelist access. Use an
approved endpoint or a self-hosted Piston instance and set
`VITE_PISTON_API_URL` to its `/api/v2/piston/execute` URL in the build
environment. Source code is sent to that endpoint when **Çalıştır** is used.