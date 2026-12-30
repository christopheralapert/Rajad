import express, { Router } from 'express';
import { detectImage, storeImage } from '../storage.js';
import { asyncHandler } from '../asyncHandler.js';

export const uploadsRouter = Router();

uploadsRouter.post('/', express.raw({ type: () => true, limit: '5mb' }), asyncHandler(async (req, res) => {
  const bytes = req.body;
  const image = Buffer.isBuffer(bytes) && detectImage(bytes);
  const declared = req.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (!image || image.contentType !== declared) {
    res.status(415).json({ error: 'Expected a JPEG, PNG or WebP image matching Content-Type' });
    return;
  }

  try {
    const url = await storeImage(bytes, image);
    res.json({ url });
  } catch {
    res.status(503).json({ error: 'Image storage unavailable' });
  }
}));

uploadsRouter.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof Error && 'status' in err && err.status === 413) {
    res.status(413).json({ error: 'Image exceeds the 5 MB limit' });
    return;
  }
  next(err);
});
