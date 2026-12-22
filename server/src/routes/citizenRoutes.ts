import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAuth, requireCitizen } from '../middleware/auth.js';

export const citizenRoutes = Router();

citizenRoutes.use(requireAuth, requireCitizen);

citizenRoutes.get('/complaints', async (req, res) => {
  const mobile = req.auth!.mobile;
  const rows = await query(
    `SELECT c.id, c.citizen_mobile AS mobile, c.citizen_name AS name, c.ward_id AS ward,
            c.category_id AS category, c.landmark, c.lat, c.lng, c.description,
            c.before_photo_url AS "beforePhoto", c.after_photo_url AS "afterPhoto",
            c.created_at AS "createdAt", c.status, c.assigned_to AS "assignedTo",
            c.rating, c.feedback_comment AS "feedbackComment", c.reopen_count AS "reopenCount",
            COALESCE(
              (SELECT json_agg(json_build_object('time', h.created_at, 'status', h.status, 'note', h.note, 'by', h.actor_name) ORDER BY h.created_at ASC)
               FROM complaint_history h WHERE h.complaint_id = c.id),
              '[]'::json
            ) AS history
     FROM complaints c
     WHERE c.citizen_mobile = $1
     ORDER BY c.created_at DESC`,
    [mobile]
  );
  res.json({ complaints: rows.rows });
});

citizenRoutes.post('/complaints', async (req, res) => {
  const schema = z.object({
    category: z.string().min(2),
    ward: z.number().int().min(1).max(30),
    landmark: z.string().min(2).max(500),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    description: z.string().max(2000).optional(),
    beforePhoto: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid complaint payload' });
    return;
  }

  const countRes = await query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM complaints`);
  const year = new Date().getFullYear();
  let seq = Number(countRes.rows[0]?.cnt || '0') + 1;
  let id = `MHR-${year}-${String(seq).padStart(4, '0')}`;
  while (((await query(`SELECT 1 FROM complaints WHERE id = $1`, [id])).rowCount || 0) > 0) {
    seq += 1;
    id = `MHR-${year}-${String(seq).padStart(4, '0')}`;
  }

  const { category, ward, landmark, lat, lng, description, beforePhoto } = parsed.data;
  const inserted = await query(
    `INSERT INTO complaints (id, citizen_id, citizen_mobile, citizen_name, ward_id, category_id, landmark, lat, lng, description, before_photo_url, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'Registered')
     RETURNING id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, category_id AS category, landmark, lat, lng, description, before_photo_url AS "beforePhoto", created_at AS "createdAt", status`,
    [id, req.auth!.sub, req.auth!.mobile, req.auth!.name || 'Citizen', ward, category, landmark.trim(), lat, lng, description?.trim() || null, beforePhoto || null]
  );

  await query(
    `INSERT INTO complaint_history (complaint_id, status, note, actor_name)
     VALUES ($1, 'Registered', 'Registered by citizen with live GPS.', $2)`,
    [id, req.auth!.name || req.auth!.mobile]
  );

  res.status(201).json({
    complaint: {
      ...inserted.rows[0],
      history: [
        {
          time: inserted.rows[0].createdAt,
          status: 'Registered',
          note: 'Registered by citizen with live GPS.',
          by: req.auth!.name || req.auth!.mobile,
        },
      ],
    },
  });
});

citizenRoutes.post('/complaints/:id/rate', async (req, res) => {
  const schema = z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Rating between 1 and 5 is required' });
    return;
  }

  const check = await query<{ id: string; citizen_mobile: string; status: string }>(
    `SELECT id, citizen_mobile, status FROM complaints WHERE id = $1`,
    [req.params.id]
  );
  const existing = check.rows[0];
  if (!existing) {
    res.status(404).json({ error: 'Complaint not found' });
    return;
  }
  if (existing.citizen_mobile !== req.auth!.mobile) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  await query(
    `UPDATE complaints SET rating = $1, feedback_comment = $2, status = 'Closed', closed_at = NOW(), updated_at = NOW() WHERE id = $3`,
    [parsed.data.rating, parsed.data.comment?.trim() || null, existing.id]
  );
  await query(
    `INSERT INTO complaint_history (complaint_id, status, note, actor_name)
     VALUES ($1, 'Closed', $2, $3)`,
    [existing.id, `Citizen rated ${parsed.data.rating}/5 stars.`, req.auth!.name || req.auth!.mobile]
  );

  res.json({ ok: true });
});

citizenRoutes.post('/complaints/:id/reopen', async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 5) {
    res.status(400).json({ error: 'Please provide a valid reopen reason (min 5 characters)' });
    return;
  }

  const check = await query<{ id: string; citizen_mobile: string }>(
    `SELECT id, citizen_mobile FROM complaints WHERE id = $1`,
    [req.params.id]
  );
  const existing = check.rows[0];
  if (!existing) {
    res.status(404).json({ error: 'Complaint not found' });
    return;
  }
  if (existing.citizen_mobile !== req.auth!.mobile) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  await query(
    `UPDATE complaints SET status = 'Reopened', reopen_count = reopen_count + 1, updated_at = NOW() WHERE id = $1`,
    [existing.id]
  );
  await query(
    `INSERT INTO complaint_history (complaint_id, status, note, actor_name)
     VALUES ($1, 'Reopened', $2, $3)`,
    [existing.id, reason, req.auth!.name || req.auth!.mobile]
  );

  res.json({ ok: true });
});

citizenRoutes.get('/bookings/tanker', async (req, res) => {
  const rows = await query(
    `SELECT id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, address, lat, lng,
            capacity_liters AS "capacityLiters", purpose, preferred_date::text AS "preferredDate",
            preferred_slot AS "preferredSlot", status, assigned_driver_name AS "assignedDriver",
            vehicle_number AS "vehicleNumber", notes, created_at AS "bookedAt"
     FROM water_tanker_bookings WHERE citizen_mobile = $1 ORDER BY created_at DESC`,
    [req.auth!.mobile]
  );
  res.json({ bookings: rows.rows });
});

citizenRoutes.post('/bookings/tanker', async (req, res) => {
  const schema = z.object({
    ward: z.number().int().min(1).max(30),
    address: z.string().min(3).max(500),
    lat: z.number(),
    lng: z.number(),
    capacityLiters: z.union([z.literal(3000), z.literal(5000), z.literal(10000)]),
    purpose: z.string().min(2).max(120),
    preferredDate: z.string(),
    preferredSlot: z.string().min(2),
    notes: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking data' });
    return;
  }

  const cnt = await query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM water_tanker_bookings`);
  const id = `TNK-${new Date().getFullYear()}-${String(Number(cnt.rows[0]?.cnt || '0') + 1).padStart(4, '0')}`;
  const d = parsed.data;

  const inserted = await query(
    `INSERT INTO water_tanker_bookings (id, citizen_id, citizen_mobile, citizen_name, ward_id, address, lat, lng, capacity_liters, purpose, preferred_date, preferred_slot, status, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Requested', $13)
     RETURNING id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, address, lat, lng, capacity_liters AS "capacityLiters", purpose, preferred_date::text AS "preferredDate", preferred_slot AS "preferredSlot", status, notes, created_at AS "bookedAt"`,
    [id, req.auth!.sub, req.auth!.mobile, req.auth!.name || 'Citizen', d.ward, d.address, d.lat, d.lng, d.capacityLiters, d.purpose, d.preferredDate, d.preferredSlot, d.notes || null]
  );
  res.status(201).json({ booking: inserted.rows[0] });
});

citizenRoutes.get('/bookings/jcb', async (req, res) => {
  const rows = await query(
    `SELECT id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, address, lat, lng,
            work_type AS "workType", duration_hours AS "durationHours", preferred_date::text AS "preferredDate",
            description, status, assigned_operator_name AS "assignedOperator",
            vehicle_number AS "vehicleNumber", notes, created_at AS "bookedAt"
     FROM jcb_bookings WHERE citizen_mobile = $1 ORDER BY created_at DESC`,
    [req.auth!.mobile]
  );
  res.json({ bookings: rows.rows });
});

citizenRoutes.post('/bookings/jcb', async (req, res) => {
  const schema = z.object({
    ward: z.number().int().min(1).max(30),
    address: z.string().min(3).max(500),
    lat: z.number(),
    lng: z.number(),
    workType: z.string().min(2).max(120),
    durationHours: z.number().int().min(1).max(72),
    preferredDate: z.string(),
    description: z.string().max(1000).optional(),
    notes: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid JCB booking data' });
    return;
  }

  const cnt = await query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM jcb_bookings`);
  const id = `JCB-${new Date().getFullYear()}-${String(Number(cnt.rows[0]?.cnt || '0') + 1).padStart(4, '0')}`;
  const d = parsed.data;

  const inserted = await query(
    `INSERT INTO jcb_bookings (id, citizen_id, citizen_mobile, citizen_name, ward_id, address, lat, lng, work_type, duration_hours, preferred_date, description, status, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'Requested', $13)
     RETURNING id, citizen_mobile AS mobile, citizen_name AS name, ward_id AS ward, address, lat, lng, work_type AS "workType", duration_hours AS "durationHours", preferred_date::text AS "preferredDate", description, status, notes, created_at AS "bookedAt"`,
    [id, req.auth!.sub, req.auth!.mobile, req.auth!.name || 'Citizen', d.ward, d.address, d.lat, d.lng, d.workType, d.durationHours, d.preferredDate, d.description || null, d.notes || null]
  );
  res.status(201).json({ booking: inserted.rows[0] });
});

citizenRoutes.get('/notifications', async (req, res) => {
  const rows = await query(
    `SELECT id, title_hi AS "titleHi", title_en AS "titleEn", body_hi AS "bodyHi", body_en AS "bodyEn",
            channel, is_read AS read, complaint_id AS "complaintId", target_mobile AS "targetMobile", created_at AS time
     FROM notifications
     WHERE target_mobile = $1 OR target_mobile IS NULL
     ORDER BY created_at DESC LIMIT 50`,
    [req.auth!.mobile]
  );
  res.json({ notifications: rows.rows });
});

citizenRoutes.post('/notifications/read-all', async (req, res) => {
  await query(`UPDATE notifications SET is_read = TRUE WHERE target_mobile = $1`, [req.auth!.mobile]);
  res.json({ ok: true });
});

citizenRoutes.post('/devices/register', async (req, res) => {
  const schema = z.object({
    platform: z.enum(['android', 'ios', 'web']),
    token: z.string().min(10),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid push device token required' });
    return;
  }

  await query(
    `INSERT INTO device_push_tokens (user_type, user_id, platform, app_flavor, token, updated_at)
     VALUES ('citizen', $1, $2, 'citizen', $3, NOW())
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, updated_at = NOW()`,
    [req.auth!.sub, parsed.data.platform, parsed.data.token]
  );
  res.json({ ok: true });
});
