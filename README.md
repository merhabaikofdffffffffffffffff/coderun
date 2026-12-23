# CodeRun

CodeRun is a static Vite app and can be deployed to Cloudflare Pages.

## Deploy with Cloudflare Pages

1. Push this repository to GitHub and create a Pages project in the Cloudflare dashboard.
2. Connect the repository and select **Vite** as the framework preset.
3. Use `npm run build` as the build command and `dist` as the build output directory.
4. Deploy. The included `.nvmrc` selects Node.js 22 for the build.

The same build settings are in `wrangler.jsonc`. To deploy from a terminal after
installing and authenticating Wrangler, run:

```sh
npm ci
npm run build
npx wrangler pages deploy dist
```

For local development, run `npm ci` and then `npm run dev`.