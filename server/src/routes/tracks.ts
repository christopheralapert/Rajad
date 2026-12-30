import { moderation } from '../moderation.js';
import { tracksSql, previewSql } from '../trackQueries.js';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler } from '../asyncHandler.js';

export const tracksRouter = Router();

const trackId = z.string().uuid();
tracksRouter.param('id', (req, res, next) => {
  if (!trackId.safeParse(req.params.id).success) {
    res.status(400).json({ error: 'Invalid id' });
    return;
  }
  next();
});

export function geometryToSvg(geometry: any, id: string) {
  let seed = 0;
  for (const char of id) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const shift = seed % 50;
  const bend = 22 + (seed >>> 8) % 26;
  const contours = Array.from({ length: 10 }, (_, i) =>
    `M-70 ${i * 29 - 42}c65 -${bend} 82 32 155 -3s99 -35 157 1s105 10 165 -9`
  ).join('');
  // Slice the decoration independently so even narrow panels show the whole route.
  const background = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
    <linearGradient id="land" x2="1" y2="1"><stop stop-color="#f2f8e9"/><stop offset="1" stop-color="#cfe8d2"/></linearGradient>
    <rect width="100%" height="100%" fill="url(#land)"/>
    <svg viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">
      <path transform="translate(${shift} 0)" d="${contours}" fill="none" stroke="#659868" opacity=".21"/>
    </svg>
    <svg viewBox="0 0 360 180" preserveAspectRatio="xMidYMid meet">`;
  const width = 360, height = 180, padding = 15;
  const parts = geometry?.type === 'LineString' ? [geometry.coordinates]
    : geometry?.type === 'MultiLineString' ? geometry.coordinates : [];
  const lines: [number, number][][] = Array.isArray(parts)
    ? parts.filter(line => Array.isArray(line) && line.length >= 2) : [];
  const pts = lines.flat();
  if (!pts.length) {
    return background + '<text x="180" y="94" text-anchor="middle" font-size="12" fill="#46634a">No geometry</text></svg></svg>';
  }

  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const dx = maxX - minX;
  const dy = maxY - minY;

  const scaleX = (width - 2 * padding) / dx;
  const scaleY = (height - 2 * padding) / dy;
  const scale = dx || dy ? Math.min(scaleX, scaleY) : 1;

  const drawnW = dx * scale;
  const drawnH = dy * scale;
  const offsetX = (width - drawnW) / 2;
  const offsetY = (height - drawnH) / 2;

  function mapPoint([x, y]: [number, number]) {
    const px = offsetX + (x - minX) * scale;
    const py = offsetY + (maxY - y) * scale; // invert Y
    return [px, py] as const;
  }

  const path = lines.map(line => line.map((pt, i) => {
    const [x, y] = mapPoint(pt);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('')).join('');
  const [x, y] = mapPoint(pts[0]);
  return background + `
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <defs><path id="route" d="${path}"/></defs>
      <use href="#route" stroke="white" stroke-width="6"/>
      <use href="#route" stroke="#2563eb" stroke-width="3"/>
    </g>
    <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#15803d" stroke="white" stroke-width="2"/>
    </svg></svg>`;
}

tracksRouter.get('/:id/preview.svg', asyncHandler(async (req, res) => {
  const [row] = await query(previewSql, [req.params.id]);

  if (!row) return res.status(404).send('Not found');

  const svg = geometryToSvg(row.geometry_geojson, req.params.id);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
}));

tracksRouter.get('/', asyncHandler(async (_req, res) => {
  const rows = await query(tracksSql(false, (await moderation()).publicReviews));

  // Keep backwards compatibility: many front-end components expect `image_url`
  const out = rows.map((r: any) => ({ ...r, image_url: r.display_image_url }));
  res.json(out);
}));

tracksRouter.get('/:id', asyncHandler(async (req, res) => {
  const [row] = await query(tracksSql(true, (await moderation()).publicReviews), [req.params.id]);

  if (!row) return res.status(404).json({ error: 'Not found' });

  const out = { ...row, image_url: (row as any).display_image_url };
  res.json(out);
}));
