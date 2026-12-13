# Wong's Golf

React + Vite golf performance app hosted on GitHub Pages.

## Enable Wong's AI Caddie

The chat interface is in the app. To enable live AI replies, deploy the included Cloudflare Worker as a secure proxy. **Never put your OpenAI API key in the React app, a Vite variable, or a committed file.**

1. Create a Cloudflare account and install Node.js/npm if needed.
2. In a terminal, clone this repository and run:
   ```sh
   cd worker
   npx wrangler login
   npx wrangler secret put OPENAI_API_KEY
   npx wrangler deploy
   ```
   Paste your OpenAI API key only into the secret prompt. The Worker prints a URL ending in `.workers.dev`.
3. In GitHub, open **Settings → Secrets and variables → Actions → Variables → New repository variable**. Set the name to `VITE_AI_API_URL` and the value to the Worker URL (for example, `https://wongs-golf-ai.<your-subdomain>.workers.dev`).
4. Push any commit to `main` (or rerun the Pages workflow) so GitHub Pages rebuilds with the endpoint.
5. Open the deployed site and try **AI Caddie**.

The Worker restricts browser requests to this GitHub Pages origin and keeps the OpenAI key server-side. The model can be changed in `worker/wrangler.toml`. OpenAI API usage is billed separately to your OpenAI API account.

## Local development

```sh
npm install
npm run dev
```

For local AI testing, set `VITE_AI_API_URL` in a local `.env.local` file to your deployed Worker URL before starting Vite. Do not add API keys to that file.
