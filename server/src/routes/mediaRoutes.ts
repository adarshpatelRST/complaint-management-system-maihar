import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

export const mediaRoutes = Router();

const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB max per image/file

const uploadSchema = z.object({
  folder: z.enum(['complaints', 'works', 'news', 'general']).default('complaints'),
  mimeType: z.enum(['image/jpeg', 'image/webp', 'image/png', 'application/pdf']).default('image/jpeg'),
  fileName: z.string().max(255).optional(),
  dataBase64: z.string().min(16),
});

mediaRoutes.post('/upload', requireAuth, async (req, res) => {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid media upload payload' });
    return;
  }

  const { folder, mimeType, fileName, dataBase64 } = parsed.data;
  const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const buffer = Buffer.from(cleanBase64, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
    res.status(413).json({ error: 'File must be between 1 byte and 5 MB' });
    return;
  }

  const inserted = await query<{ id: string }>(
    `INSERT INTO media_files (folder, mime_type, file_name, size_bytes, data, uploaded_by_type, uploaded_by_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      folder,
      mimeType,
      fileName?.trim() || null,
      buffer.length,
      buffer,
      req.auth!.userType,
      req.auth!.sub,
    ]
  );

  const id = inserted.rows[0].id;
  res.status(201).json({
    id,
    url: `/v1/media/${id}`,
    sizeBytes: buffer.length,
  });
});

mediaRoutes.get('/:id', async (req, res) => {
  const id = req.params.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    res.status(400).json({ error: 'Invalid media id' });
    return;
  }

  const result = await query<{ mime_type: string; data: Buffer; file_name: string | null }>(
    `SELECT mime_type, data, file_name FROM media_files WHERE id = $1 LIMIT 1`,
    [id]
  );
  const file = result.rows[0];
  if (!file) {
    res.status(404).json({ error: 'Media file not found' });
    return;
  }

  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('Content-Length', String(file.data.length));
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  if (file.file_name) {
    res.setHeader('Content-Disposition', `inline; filename="${file.file_name.replace(/"/g, '')}"`);
  }
  res.send(file.data);
});
