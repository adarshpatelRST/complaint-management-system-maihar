import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { AuthPayload, requireAuth, requireCitizen, requireEmployeeRoles, signAccessToken, signRefreshToken } from '../middleware/auth.js';
import { sendOtpSms, verifyMessageCentralOtp } from '../services/smsService.js';

export const authRoutes = Router();

const sendOtpSchema = z.object({
  mobile: z.string().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'),
  purpose: z.enum(['citizen_login', 'citizen_register', 'citizen_recover']).default('citizen_register'),
});

authRoutes.post('/citizen/otp/send', async (req, res) => {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    return;
  }

  const { mobile, purpose } = parsed.data;

  if (purpose !== 'citizen_register' && purpose !== 'citizen_recover') {
    res.status(400).json({ error: 'Login uses your 4-digit PIN. OTP is only used during sign up or account recovery.' });
    return;
  }

  const existing = await query<{ id: string; pin_hash: string | null }>(
    `SELECT id, pin_hash FROM citizens WHERE mobile = $1 AND deleted_at IS NULL`,
    [mobile]
  );
  if (purpose === 'citizen_register' && (existing.rowCount || 0) > 0 && existing.rows[0]?.pin_hash) {
    res.status(409).json({ error: 'This mobile number is already registered. Please login with your PIN.' });
    return;
  }
  if (purpose === 'citizen_recover') {
    if ((existing.rowCount || 0) > 0 && existing.rows[0]?.pin_hash) {
      res.status(409).json({ error: 'This mobile number already has an active account. Please login with your PIN.' });
      return;
    }
    const deletedRes = await query<{ id: string }>(
      `SELECT id FROM citizens WHERE mobile = $1 AND deleted_at IS NOT NULL ORDER BY deleted_at DESC NULLS LAST, updated_at DESC LIMIT 1`,
      [mobile]
    );
    if ((deletedRes.rowCount || 0) === 0) {
      res.status(404).json({ error: 'No deleted account found for this mobile number. Please sign up first.' });
      return;
    }
  }

  if (env.bypassOtp) {
    res.json({
      ok: true,
      provider: 'bypass',
      expiresInSeconds: 300,
      bypassOtp: true,
      devOtp: env.bypassOtpCode,
    });
    return;
  }

  // Rate-limit: max 3 OTPs in last 10 minutes
  const recent = await query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM otp_sessions
     WHERE mobile = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
    [mobile]
  );
  if (Number(recent.rows[0]?.count || '0') >= 3) {
    res.status(429).json({ error: 'Too many OTP requests. Please wait 10 minutes.' });
    return;
  }

  if (env.smsProvider === 'messagecentral') {
    const smsRes = await sendOtpSms(mobile);
    await query(
      `INSERT INTO otp_sessions (mobile, purpose, otp_hash, provider, external_ref, expires_at)
       VALUES ($1, $2, NULL, 'messagecentral', $3, NOW() + INTERVAL '5 minutes')`,
      [mobile, purpose, smsRes.verificationId || null]
    );
    res.json({
      ok: true,
      provider: smsRes.provider,
      expiresInSeconds: 300,
    });
    return;
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const otpHash = await bcrypt.hash(otp, 8);

  await query(
    `INSERT INTO otp_sessions (mobile, purpose, otp_hash, provider, expires_at)
     VALUES ($1, $2, $3, 'local', NOW() + INTERVAL '5 minutes')`,
    [mobile, purpose, otpHash]
  );

  const smsRes = await sendOtpSms(mobile, otp);
  res.json({
    ok: true,
    provider: smsRes.provider,
    expiresInSeconds: 300,
    ...(smsRes.devOtp ? { devOtp: smsRes.devOtp } : {}),
  });
});

const verifyOtpSchema = z.object({
  mobile: z.string().regex(/^[6-9]\d{9}$/),
  otp: z.string().min(4).max(6),
  name: z.string().min(2).max(120).optional(),
  wardId: z.number().int().min(1).max(30).optional(),
  pin: z.string().regex(/^\d{4}$/, 'Please set a valid 4-digit PIN.').optional(),
  purpose: z.enum(['citizen_register', 'citizen_recover']).default('citizen_register'),
});

authRoutes.post('/citizen/otp/verify', async (req, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid mobile or OTP format' });
    return;
  }

  const { mobile, otp, name, wardId, pin, purpose } = parsed.data;
  if (purpose === 'citizen_register' && !pin) {
    res.status(400).json({ error: 'Please set a valid 4-digit PIN.' });
    return;
  }

  const isBypassed = env.bypassOtp && otp === env.bypassOtpCode;

  if (!isBypassed) {
    const sessionRes = await query<{
      id: string;
      otp_hash: string | null;
      provider: string | null;
      external_ref: string | null;
      attempts: number;
    }>(
      `SELECT id, otp_hash, provider, external_ref, attempts FROM otp_sessions
       WHERE mobile = $1 AND verified_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [mobile]
    );

    const session = sessionRes.rows[0];
    if (!session) {
      res.status(400).json({ error: 'OTP expired or not requested' });
      return;
    }

    if (session.attempts >= 5) {
      res.status(429).json({ error: 'Too many invalid OTP attempts. Request a new OTP.' });
      return;
    }

    let matched = false;
    if (session.provider === 'messagecentral') {
      if (!session.external_ref) {
        res.status(400).json({ error: 'OTP session missing verification reference' });
        return;
      }
      matched = await verifyMessageCentralOtp(session.external_ref, otp);
    } else if (session.otp_hash) {
      matched = await bcrypt.compare(otp, session.otp_hash);
    }

    if (!matched) {
      await query(`UPDATE otp_sessions SET attempts = attempts + 1 WHERE id = $1`, [session.id]);
      res.status(401).json({ error: 'Incorrect OTP' });
      return;
    }

    await query(`UPDATE otp_sessions SET verified_at = NOW() WHERE id = $1`, [session.id]);
  }

  const pinHash = pin ? await bcrypt.hash(pin, 10) : null;
  let recovered = false;
  let citizenRes = await query<{ id: string; mobile: string; name: string; ward_id: number; pin_hash: string | null }>(
    `SELECT id, mobile, name, ward_id, pin_hash FROM citizens WHERE mobile = $1 AND deleted_at IS NULL`,
    [mobile]
  );

  if (purpose === 'citizen_recover') {
    if ((citizenRes.rowCount || 0) > 0 && citizenRes.rows[0]?.pin_hash) {
      res.status(409).json({ error: 'This mobile number already has an active account. Please login with your PIN.' });
      return;
    }
    const deletedRes = await query<{ id: string; pin_hash: string | null }>(
      `SELECT id, pin_hash FROM citizens WHERE mobile = $1 AND deleted_at IS NOT NULL ORDER BY deleted_at DESC NULLS LAST, updated_at DESC LIMIT 1`,
      [mobile]
    );
    const deleted = deletedRes.rows[0];
    if (!deleted) {
      res.status(404).json({ error: 'No deleted account found for this mobile number. Please sign up first.' });
      return;
    }
    if (!pinHash && !deleted.pin_hash) {
      res.status(400).json({ error: 'Please set a valid 4-digit PIN.' });
      return;
    }
    citizenRes = await query(
      `UPDATE citizens
       SET deleted_at = NULL,
           pin_hash = COALESCE($1, pin_hash),
           updated_at = NOW()
       WHERE id = $2 AND deleted_at IS NOT NULL
       RETURNING id, mobile, name, ward_id, pin_hash`,
      [pinHash, deleted.id]
    );
    recovered = true;
  } else if ((citizenRes.rowCount || 0) > 0) {
    const existing = citizenRes.rows[0];
    if (existing.pin_hash) {
      res.status(409).json({ error: 'This mobile number is already registered. Please login with your PIN.' });
      return;
    }
    citizenRes = await query(
      `UPDATE citizens
       SET name = COALESCE(NULLIF($1, ''), name),
           ward_id = COALESCE($2, ward_id),
           pin_hash = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, mobile, name, ward_id, pin_hash`,
      [name?.trim() || '', wardId ?? null, pinHash, existing.id]
    );
  } else {
    if (!name || !wardId) {
      res.status(400).json({ error: 'Name and wardId are required to complete registration' });
      return;
    }
    try {
      citizenRes = await query(
        `INSERT INTO citizens (mobile, name, ward_id, pin_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING id, mobile, name, ward_id, pin_hash`,
        [mobile, name.trim(), wardId, pinHash]
      );
    } catch (err) {
      const pgErr = err as { code?: string };
      if (pgErr.code === '23505') {
        res.status(409).json({ error: 'This mobile number is already registered. Please login with your PIN.' });
        return;
      }
      throw err;
    }
  }

  const citizen = citizenRes.rows[0];
  const payload: AuthPayload = {
    sub: citizen.id,
    userType: 'citizen',
    mobile: citizen.mobile,
    name: citizen.name,
  };

  res.json({
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    recovered,
    citizen: {
      id: citizen.id,
      mobile: citizen.mobile,
      name: citizen.name,
      ward: citizen.ward_id,
      isAuthenticated: true,
    },
  });
});

authRoutes.post('/citizen/login', async (req, res) => {
  const loginSchema = z.object({
    mobile: z.string().regex(/^[6-9]\d{9}$/, 'Valid 10-digit Indian mobile number required'),
    pin: z.string().regex(/^\d{4}$/, 'Please enter your 4-digit PIN.'),
  });
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid mobile or PIN format' });
    return;
  }

  const { mobile, pin } = parsed.data;
  const citizenRes = await query<{
    id: string;
    mobile: string;
    name: string;
    ward_id: number;
    pin_hash: string | null;
  }>(
    `SELECT id, mobile, name, ward_id, pin_hash FROM citizens WHERE mobile = $1 AND deleted_at IS NULL`,
    [mobile]
  );

  const citizen = citizenRes.rows[0];
  if (!citizen) {
    const deletedRes = await query<{ id: string }>(
      `SELECT id FROM citizens WHERE mobile = $1 AND deleted_at IS NOT NULL LIMIT 1`,
      [mobile]
    );
    if ((deletedRes.rowCount || 0) > 0) {
      res.status(410).json({
        error: 'This account was deleted. Recover your previous account or sign up again. [ACCOUNT_DELETED]',
        code: 'ACCOUNT_DELETED',
        canRecover: true,
      });
      return;
    }
    res.status(404).json({ error: 'Mobile number not registered. Please sign up first.' });
    return;
  }
  if (!citizen.pin_hash) {
    res.status(401).json({ error: 'PIN not set for this account. Please sign up with OTP to set a 4-digit PIN.' });
    return;
  }

  const matched = await bcrypt.compare(pin, citizen.pin_hash);
  if (!matched) {
    res.status(401).json({ error: 'Incorrect PIN. Please check and try again.' });
    return;
  }

  const payload: AuthPayload = {
    sub: citizen.id,
    userType: 'citizen',
    mobile: citizen.mobile,
    name: citizen.name,
  };

  res.json({
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    citizen: {
      id: citizen.id,
      mobile: citizen.mobile,
      name: citizen.name,
      ward: citizen.ward_id,
      isAuthenticated: true,
    },
  });
});

authRoutes.post('/officer/login', async (req, res) => {
  const schema = z.object({
    identifier: z.string().min(3),
    password: z.string().min(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Employee ID/mobile and password are required' });
    return;
  }

  const { identifier, password } = parsed.data;
  const cleanedId = identifier.trim().toUpperCase();
  const cleanedMobile = identifier.replace(/\D/g, '');

  const empRes = await query<{
    id: string;
    emp_code: string;
    name_hi: string;
    name_en: string;
    mobile: string;
    role: AuthPayload['role'];
    department_id: string;
    password_hash: string;
    active: boolean;
  }>(
    `SELECT id, emp_code, name_hi, name_en, mobile, role, department_id, password_hash, active
     FROM employees
     WHERE UPPER(emp_code) = $1 OR mobile = $2
     LIMIT 1`,
    [cleanedId, cleanedMobile]
  );

  const emp = empRes.rows[0];
  if (!emp || !emp.active) {
    res.status(401).json({ error: 'Invalid credentials or inactive employee account' });
    return;
  }

  const ok = await bcrypt.compare(password, emp.password_hash);
  if (!ok) {
    res.status(401).json({ error: 'Incorrect password' });
    return;
  }

  const payload: AuthPayload = {
    sub: emp.id,
    userType: 'employee',
    mobile: emp.mobile,
    role: emp.role,
    departmentId: emp.department_id,
    empCode: emp.emp_code,
    name: emp.name_en,
  };

  res.json({
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
    employee: {
      id: emp.id,
      empCode: emp.emp_code,
      nameHi: emp.name_hi,
      nameEn: emp.name_en,
      mobile: emp.mobile,
      role: emp.role,
      department: emp.department_id,
      active: emp.active,
    },
  });
});

authRoutes.post('/refresh', async (req, res) => {
  const refreshToken = req.body?.refreshToken;
  if (!refreshToken || typeof refreshToken !== 'string') {
    res.status(400).json({ error: 'refreshToken is required' });
    return;
  }
  try {
    const decoded = jwt.verify(refreshToken, env.jwtRefreshSecret) as AuthPayload;
    const { sub, userType, mobile, role, departmentId, empCode, name } = decoded;
    const cleanPayload: AuthPayload = { sub, userType, mobile, role, departmentId, empCode, name };
    res.json({ accessToken: signAccessToken(cleanPayload) });
  } catch {
    res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
});

authRoutes.get('/citizen/me', requireAuth, requireCitizen, async (req, res) => {
  const result = await query(
    `SELECT id, mobile, name, ward_id AS ward, created_at FROM citizens WHERE id = $1 AND deleted_at IS NULL`,
    [req.auth!.sub]
  );
  if (result.rowCount === 0) {
    res.status(404).json({ error: 'Citizen not found' });
    return;
  }
  res.json({ citizen: { ...result.rows[0], isAuthenticated: true } });
});

authRoutes.get('/officer/me', requireAuth, requireEmployeeRoles(), async (req, res) => {
  const result = await query<{
    id: string;
    emp_code: string;
    name_hi: string;
    name_en: string;
    mobile: string;
    role: AuthPayload['role'];
    department_id: string;
    active: boolean;
  }>(
    `SELECT id, emp_code, name_hi, name_en, mobile, role, department_id, active
     FROM employees
     WHERE id = $1 AND active = true`,
    [req.auth!.sub]
  );
  const emp = result.rows[0];
  if (!emp) {
    res.status(401).json({ error: 'Invalid or inactive employee account' });
    return;
  }
  res.json({
    employee: {
      id: emp.id,
      empCode: emp.emp_code,
      nameHi: emp.name_hi,
      nameEn: emp.name_en,
      mobile: emp.mobile,
      role: emp.role,
      department: emp.department_id,
      wards: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
      active: emp.active,
    },
  });
});

authRoutes.patch('/citizen/me', requireAuth, requireCitizen, async (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(120).optional(),
    wardId: z.number().int().min(1).max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update payload' });
    return;
  }

  const updated = await query(
    `UPDATE citizens
     SET name = COALESCE($1, name),
         ward_id = COALESCE($2, ward_id),
         updated_at = NOW()
     WHERE id = $3 AND deleted_at IS NULL
     RETURNING id, mobile, name, ward_id AS ward`,
    [parsed.data.name?.trim() || null, parsed.data.wardId || null, req.auth!.sub]
  );
  res.json({ citizen: { ...updated.rows[0], isAuthenticated: true } });
});

authRoutes.delete('/citizen/me', requireAuth, requireCitizen, async (req, res) => {
  await query(
    `UPDATE citizens SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
    [req.auth!.sub]
  );
  res.json({ ok: true, message: 'Account scheduled for deletion' });
});
