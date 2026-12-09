# VYRA

Watch Beyond. Feel Everything.

VYRA is a responsive video discovery and watchlist experience. YouTube Data API requests are proxied through a Vercel serverless function; keep `YOUTUBE_API_KEY` in Vercel environment variables and never commit secrets.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` for local serverless development, or configure `YOUTUBE_API_KEY` in your deployment environment.
3. `npm run dev` for the Vite frontend. For the API route locally, use `vercel dev`.
4. `npm run build`

Only embed videos that are available for embedding and respect each creator's rights and YouTube's terms.
