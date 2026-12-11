import {readFile} from 'node:fs/promises';
import {defineConfig, type Plugin} from 'vite';

function scheduleMock(): Plugin {
  const file = new URL('./data/schedule.json', import.meta.url);
  return {
    name: 'dental-plan-schedule-mock',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== '/api/external-schedule') return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.setHeader('Allow', 'GET');
          res.end(JSON.stringify({error: 'Method not allowed'}));
          return;
        }
        try {
          res.end(await readFile(file));
        } catch {
          res.statusCode = 503;
          res.end(JSON.stringify({error: 'Schedule unavailable'}));
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [scheduleMock()],
  server: {allowedHosts: ['.e2b.app']},
});
