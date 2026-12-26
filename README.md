# MewFlo

Describe a mood, a moment or a sound. MewFlo writes the playlist, checks that every song is real, and saves it to Spotify or YouTube Music.

**Live:** [mewflo.vercel.app](https://mewflo.vercel.app)

## What it does

- Makes a playlist from one sentence, or from songs, artists, genres, languages and moods you pick
- Looks each song up in Apple's catalog, then replaces invented songs, and explicit ones unless you allow them
- Orders songs by energy: rise and settle, build up, or wind down
- Lets you preview, swap, remove, or rework the list with a short note
- Saves to Spotify or YouTube Music, or plays on YouTube with no sign-in
- Shares by link, copied text or CSV. There is no database: the playlist is stored in the link itself

## How it works

1. The model proposes more songs than needed, each with a fit score, an energy level and a genre (`api/_lib/models.ts`).
2. Plain code picks the final set for fit and variety, orders it by energy, and keeps the rest as spares (`api/_lib/engine.ts`).
3. The browser checks each song against the iTunes Search API and draws on the spares when one fails (`src/lib/settle.ts`).

Swapping, removing and reordering use no AI calls. The rules live in code, so any model that returns JSON will do.

## Run it locally

You need Node.js 20.3 or newer, and a key for at least one AI provider.

```bash
git clone https://github.com/YaseensCodeMuseum/MewFlo.git
cd MewFlo
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The API runs inside the same dev server. Use this address rather than `localhost`, because Spotify does not accept `localhost` as a redirect address.

Run the tests with `npm test`.

### Environment variables

Put these in `.env` in the project root. It is gitignored.

```env
# AI providers: set at least one. They are tried in this order.
GEMINI_API_KEY=
GROQ_API_KEY=
OPENROUTER_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=

# Spotify
VITE_SPOTIFY_CLIENT_ID=
VITE_SPOTIFY_REDIRECT_URI=http://127.0.0.1:5173/callback

# YouTube Music
VITE_YOUTUBE_CLIENT_ID=
VITE_YOUTUBE_REDIRECT_URI=http://127.0.0.1:5173/callback
YOUTUBE_CLIENT_ID=
YOUTUBE_CLIENT_SECRET=
YOUTUBE_API_KEY=
```

Anything starting with `VITE_` ends up in the public JavaScript, so never put a secret there.

Optional:

| Variable | Purpose |
| --- | --- |
| `AI_ORDER` | Providers to use, in order, such as `groq,gemini` |
| `GEMINI_MODEL`, `GROQ_MODEL`, `OPENROUTER_MODEL`, `OPENAI_MODEL`, `ANTHROPIC_MODEL` | Replace a provider's default models (comma-separated) |
| `VITE_ADSENSE_SLOT` | Ad slot ID. Ads stay off without it |

### Accounts you need

- **Spotify:** create an app in the [developer dashboard](https://developer.spotify.com/dashboard) and add the redirect address. New apps only work for the owner and a few invited accounts.
- **Google:** create a project in the [Cloud console](https://console.cloud.google.com), enable YouTube Data API v3, then create an OAuth client and an API key. The default quota allows 100 searches a day, so found videos are cached for all listeners.

## Deploy

Import the repository in [Vercel](https://vercel.com) and add the variables above, with the redirect addresses set to `https://<your-domain>/callback`. The site is served statically and `api/index.ts` runs as one function.

## License

MIT. See [LICENSE](LICENSE).

## Contact

[@yaleftonseen](https://instagram.com/yaleftonseen) on Instagram, or [yaseensportfolio.vercel.app](https://yaseensportfolio.vercel.app)
