# VYRA — Watch Beyond. Feel Everything.

VYRA is a React 18 + Vite 5 music-video discovery app. It uses the YouTube Data API through a Vercel serverless route; the API key is never shipped to the browser.

## Local development (Windows PowerShell)

```powershell
git clone https://github.com/ahabib69/Vyra.git
cd Vyra
npm install
Copy-Item .env.example .env
# Edit .env and set YOUTUBE_API_KEY
npm run dev
```

Open the Vite URL printed in the terminal (normally http://localhost:5173).

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | Local `.env` and Vercel server environment | YouTube Data API v3 search. Server-only; do not prefix with VITE_. |
| `VITE_SUPABASE_URL` | Local `.env` and Vercel environment | Optional Supabase Realtime Vibe Rooms project URL. |
| `VITE_SUPABASE_ANON_KEY` | Local `.env` and Vercel environment | Optional Supabase public anon key. Never use a service-role key in the browser. |

For Vibe Rooms, create a Supabase project, enable Realtime, add the two `VITE_SUPABASE_*` variables, then redeploy. Rooms use ephemeral Realtime broadcasts; they do not store chat or room history.

## Production

```powershell
npm run build
npm run preview
```

Vercel deploys the Vite app and the `api/search.js` serverless function. Add `YOUTUBE_API_KEY` in Project Settings → Environment Variables for Production, Preview, and Development, then redeploy.

## Current feature notes

- Local watchlist, watch history, custom playlists and queue use this browser's localStorage.
- The embedded YouTube player is controlled through the official IFrame Player API.
- Audio-only mode hides the video surface; YouTube still streams audio/video in the embedded player.
- Lyrics are intentionally not fabricated when no verified lyrics source is connected.
- The YouTube embed does not expose its cross-origin video element, so native Picture-in-Picture cannot be guaranteed.
- Beat pulse is a visual animation, not microphone or decoded audio analysis.
- The weekly recap reports local history counts; accurate listening minutes require playback-duration analytics.


## Search quota resilience

- Search responses are cached at the Vercel edge and in each visitor's browser to reduce duplicate `search.list` calls.
- When YouTube's daily Search Queries bucket is exhausted, VYRA automatically switches to the official `videos.list?chart=mostPopular` feed, which uses a separate quota bucket, then ranks those videos against the visitor's interests.
- If the Popular chart is unavailable too, VYRA continues with a small built-in video catalogue instead of failing the feed.
- No additional environment variables are required for the fallback. The YouTube API key remains server-only.
