import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, Plugin } from 'vite';

/** Serves the Vercel function in api/ from the dev server, so `npm run dev` is the whole app. */
function devApi(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      // Vercel injects these in production. Local values never reach the bundle.
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, value] of Object.entries(env)) process.env[key] ??= value;
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/') || req.url.startsWith('/api/_lib/')) return next();
        try {
          const { default: app } = await server.ssrLoadModule('/api/index.ts');
          app(req, res, next);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), devApi()],
  // Spotify accepts http://127.0.0.1 as a redirect address, but not localhost.
  server: { host: '127.0.0.1' },
  build: {
    rollupOptions: { output: { manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom'] } } },
  },
});
