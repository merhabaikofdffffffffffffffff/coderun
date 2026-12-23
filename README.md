# CodeRun

CodeRun is a Vite app deployed as a Cloudflare Worker with static assets.

## Deploy with Cloudflare Workers

1. Connect this GitHub repository to a Worker in the Cloudflare dashboard.
2. Set the build command to `npm run build`.
3. Set the deploy command to `npx wrangler deploy`.
4. The included `.nvmrc` selects Node.js 22 for the build.

`wrangler.jsonc` publishes the `dist` directory as static assets. To deploy from a
terminal after installing and authenticating Wrangler, run:

```sh
npm ci
npm run build
npx wrangler deploy
```

For local development, run `npm ci` and then `npm run dev`.