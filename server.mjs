import express from 'express';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const app = express();
app.disable('x-powered-by');
app.all('/api/external-schedule', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.set('Allow', 'GET, HEAD').status(405).json({error: 'Method not allowed'});
  }
  try {
    const schedule = JSON.parse(await readFile(new URL('./data/schedule.json', import.meta.url), 'utf8'));
    return res.json(schedule);
  } catch {
    return res.status(503).json({error: 'Schedule unavailable'});
  }
});
app.use(express.static(fileURLToPath(new URL('./dist/', import.meta.url))));
const port = Number(process.env.PORT ?? 3000);
app.listen(port, '0.0.0.0', () => console.log(`DentalPlan listening on port ${port}`));
