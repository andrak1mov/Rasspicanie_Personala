import express from 'express';
import {createScheduleApi} from './server/schedule.mjs';
import {fileURLToPath} from 'node:url';

const app = express();
app.disable('x-powered-by');
app.use('/api/external-schedule', createScheduleApi());
app.use(express.static(fileURLToPath(new URL('./dist/', import.meta.url))));
const port = Number(process.env.PORT ?? 3000);
app.listen(port, '0.0.0.0', () => console.log(`DentalPlan listening on port ${port}`));
