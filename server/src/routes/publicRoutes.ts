import { Router } from 'express';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';

export const publicRoutes = Router();

// Simple in-memory 24h reverse-geocode cache to protect free Nominatim rate limit
const geocodeCache = new Map<string, { expiresAt: number; data: unknown }>();

publicRoutes.get('/bootstrap', async (_req, res) => {
  const [wards, categories, notices, templeFeed] = await Promise.all([
    query(`SELECT id, name_hi AS "nameHi", name_en AS "nameEn", center_lat AS lat, center_lng AS lng, councillor_name_hi AS "councillorNameHi", councillor_name_en AS "councillorNameEn", councillor_phone AS "councillorPhone", supervisor_name_hi AS "supervisorNameHi", supervisor_name_en AS "supervisorNameEn", supervisor_phone AS "supervisorPhone" FROM wards WHERE active = TRUE ORDER BY id`),
    query(`SELECT id, sla_hours AS "slaHours", label_hi AS "labelHi", label_en AS "labelEn", dept_hi AS "deptHi", dept_en AS "deptEn" FROM complaint_categories WHERE active = TRUE`),
    query(`SELECT id, title_hi AS "titleHi", title_en AS "titleEn", body_hi AS "bodyHi", body_en AS "bodyEn", notice_date::text AS date, department_hi AS "departmentHi", department_en AS "departmentEn", type, created_at AS "createdAt" FROM notices ORDER BY created_at DESC LIMIT 20`),
    query(`SELECT crowd_level AS "crowdLevel", wait_time_minutes AS "waitTimeMinutes", ropeway_status AS "ropewayStatus", ropeway_note_hi AS "ropewayNoteHi", ropeway_note_en AS "ropewayNoteEn", stairs_note_hi AS "stairsNoteHi", stairs_note_en AS "stairsNoteEn", aarti_timings_json AS "aartiTimings", facilities_json AS facilities, updated_at AS "updatedAt" FROM temple_live_feed WHERE id = 1`),
  ]);

  res.json({
    wards: wards.rows,
    categories: categories.rows,
    notices: notices.rows,
    templeFeed: templeFeed.rows[0] || null,
  });
});

publicRoutes.get('/works', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const sql = `
    SELECT id, title_hi AS "titleHi", title_en AS "titleEn", category,
           category_label_hi AS "categoryLabelHi", category_label_en AS "categoryLabelEn",
           description_hi AS "descriptionHi", description_en AS "descriptionEn",
           completion_date AS "completionDate", ward_id AS ward,
           ward_name_hi AS "wardNameHi", ward_name_en AS "wardNameEn",
           budget,
           CASE WHEN key_metric_value IS NOT NULL THEN json_build_object('value', key_metric_value, 'labelHi', key_metric_label_hi, 'labelEn', key_metric_label_en) ELSE NULL END AS "keyMetric",
           photo_before_url AS "photoBefore", photo_after_url AS "photoAfter", photo_url AS photo,
           photos_json AS photos,
           status_badge_hi AS "statusBadgeHi", status_badge_en AS "statusBadgeEn",
           created_at AS "createdAt"
    FROM municipal_works
    ${category ? 'WHERE category = $1' : ''}
    ORDER BY sort_order ASC, created_at DESC`;
  const result = await query(sql, category ? [category] : []);
  res.json({ works: result.rows });
});

publicRoutes.get('/news', async (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const sql = `
    SELECT id, title_hi AS "titleHi", title_en AS "titleEn", category,
           category_label_hi AS "categoryLabelHi", category_label_en AS "categoryLabelEn",
           published_date::text AS date, time_hi AS "timeHi", time_en AS "timeEn",
           is_today AS "isToday", is_breaking AS "isBreaking",
           summary_hi AS "summaryHi", summary_en AS "summaryEn",
           content_hi AS "contentHi", content_en AS "contentEn",
           source_dept_hi AS "sourceDeptHi", source_dept_en AS "sourceDeptEn",
           photo_url AS photo,
           photos_json AS photos,
           created_at AS "createdAt",
           updated_at AS "updatedAt"
    FROM news_articles
    ${category ? 'WHERE category = $1' : ''}
    ORDER BY created_at DESC`;
  const result = await query(sql, category ? [category] : []);
  res.json({ news: result.rows });
});

publicRoutes.get('/geocode/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Valid lat and lng query parameters are required' });
    return;
  }

  const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ cached: true, result: cached.data });
    return;
  }

  try {
    const url = `${env.nominatimUrl}/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=en`;
    const upstream = await fetch(url, {
      headers: { 'User-Agent': env.nominatimUserAgent },
    });
    if (!upstream.ok) {
      res.status(502).json({ error: 'Geocoding upstream error' });
      return;
    }
    const json = await upstream.json();
    geocodeCache.set(cacheKey, { expiresAt: Date.now() + 24 * 60 * 60 * 1000, data: json });
    res.json({ cached: false, result: json });
  } catch {
    res.status(502).json({ error: 'Unable to reach OSM Nominatim service' });
  }
});
