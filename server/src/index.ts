import { app } from './app.js';

import { moderation } from './moderation.js';

moderation().catch(() => console.warn('Review status check failed. Will retry on demand.'));

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`API listening on http://localhost:${port}`);
});
