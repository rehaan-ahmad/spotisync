# SpotiSync

Move a Spotify playlist or Liked Songs to YouTube Music from your browser. Choose **Try a sample** to explore the preview without signing in.

1. Use [Exportify](https://exportify.app/) to export a Spotify playlist.
2. Drop the CSV into SpotiSync. Review the tracks and choose a playlist name.
3. Select **Sign in with Google & transfer**. Keep the tab open until the summary appears.

A new name creates a private YouTube playlist. An existing name appends to the first matching playlist, skipping video IDs already present. Use a unique name if several playlists share a title. SpotiSync searches for each song by title and artist and adds the top music video. Versions can differ, and [YouTube Music may filter some videos](https://support.google.com/youtubemusic/answer/7205933).

## Deploy on Vercel

Import this repository in [Vercel](https://vercel.com/new) at the project root and deploy. The included configuration builds a static Vite site in `dist`. Preview and sample mode work immediately.

To enable transfers, the site owner completes these steps once.

1. In a Google Cloud project, [enable YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com). Set up the OAuth consent screen and audience. For testing, add your Google account as a test user. For public access, complete Google's publication and verification requirements for the `https://www.googleapis.com/auth/youtube` scope.
2. [Create a Web application OAuth client](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid). Add the exact production origin, such as `https://your-project.vercel.app`, under **Authorized JavaScript origins**. Add `http://localhost:5173` for local use.
3. Set `VITE_GOOGLE_CLIENT_ID` in the Vercel project's environment variables to the public client ID and redeploy. Never put a client secret, token or cookies in a Vite variable.

The CSV is parsed locally. During transfer the browser sends song queries and playlist requests directly to Google. The [Google access token](https://developers.google.com/identity/oauth2/web/guides/use-token-model) stays in memory. No backend, database, Python installation or browser header export is needed.

## Large playlists

Each track needs one search. Google's [default quota](https://developers.google.com/youtube/v3/determine_quota_cost) allows 100 searches per project per day, shared across users. If interrupted, choose **Save remaining tracks as CSV** before leaving the page. Import that smaller file later using the same account and playlist name. Reimporting the whole library repeats searches.

## Local development

Use Node.js 22.12+ and run `npm ci` followed by `npm run dev`. For live transfers, copy `.env.example` to `.env.local`, set the client ID and restart Vite.

- `npm test` checks CSV parsing and mocked YouTube behavior.
- `npm run test:browser` starts a test server and exercises the interface with mocked Google services. Set `CHROMIUM_PATH` to your Chromium executable if it differs from `/usr/bin/microsoft-edge`.
- `npm run build` produces the deployment files.

The [legacy Python CLI guide](USAGE.md) is available for existing local users.
