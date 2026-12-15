import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createNewsWorker } from './workers/news-api.js';

const newsWorker = createNewsWorker();

function newsApiPlugin() {
  return {
    name: 'reignfm-news-api',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (!request.url || new URL(request.url, 'http://localhost').pathname !== '/api/news') {
          next();
          return;
        }
        try {
          const headers = Object.fromEntries(Object.entries(request.headers)
            .map(([name, value]) => [name, Array.isArray(value) ? value.join(', ') : value]));
          const apiRequest = new Request(new URL(request.url, 'http://localhost'), {
            method: request.method,
            headers,
          });
          const apiResponse = await newsWorker.fetch(apiRequest, {
            ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:5180',
          });
          response.statusCode = apiResponse.status;
          apiResponse.headers.forEach((value, name) => response.setHeader(name, value));
          response.end(Buffer.from(await apiResponse.arrayBuffer()));
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), newsApiPlugin()],
  optimizeDeps: { exclude: ['maplibre-gl'] },
  server: { port: 5180, strictPort: true },
});
