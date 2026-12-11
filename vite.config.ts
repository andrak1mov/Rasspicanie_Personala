import express from 'express';
import {defineConfig} from 'vite';
import {createScheduleApi} from './server/schedule.mjs';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'dental-plan-schedule-api',
    apply: 'serve',
    configureServer(server) {
      const app = express();
      app.disable('x-powered-by');
      app.use('/api/external-schedule', createScheduleApi());
      server.middlewares.use(app);
    },
  }],
  server: {allowedHosts: ['.e2b.app']},
});
