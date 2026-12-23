/**
 * AWS Lambda Function URL handler (Node.js 22.x) for Message Central VerifyNow OTP.
 * Connects securely to Message Central (VerifyNow v3) and Amplify PostgREST RPCs.
 *
 * Routes:
 *   POST /otp/send    { mobile, purpose? }
 *   POST /otp/verify  { mobile, otp, name?, wardId?, pin?, purpose? }
 */

const MC_BASE = 'https://cpaas.messagecentral.com';
let cachedAuthToken = '';
let cachedAuthExpiresAt = 0;

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    },
    body: JSON.stringify(body),
  };
}

async function callAmplifyRpc(fnName, payload) {
  const origin = (process.env.AMPLIFY_BACKEND_URL || '').trim().replace(/\/+$/, '').replace(/\/(v1|rest)$/i, '');
  const apiKey = (process.env.AMPLIFY_API_KEY || '').trim();
  if (!origin) {
    throw new Error('AMPLIFY_BACKEND_URL is not configured');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers.apikey = apiKey;
  }

  const res = await fetch(`${origin}/rest/rpc/${fnName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || data.error || `RPC ${fnName} failed (${res.status})`);
    err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 400;
    if (data.code === '42900') err.statusCode = 429;
    if (data.code === '23505') err.statusCode = 409;
    if (data.code === 'P0002') err.statusCode = 404;
    if (data.code === '28000') err.statusCode = 401;
    throw err;
  }
  return data;
}

async function getMessageCentralAuthToken(forceRefresh = false) {
  const directKey = (process.env.MESSAGECENTRAL_KEY || '').trim();
  const explicitToken = (process.env.MESSAGECENTRAL_AUTH_TOKEN || '').trim();

  if (explicitToken) return explicitToken;
  if (directKey.startsWith('MC_')) return directKey;
  if (!directKey) throw new Error('MESSAGECENTRAL_KEY is not configured');

  if (!forceRefresh && cachedAuthToken && Date.now() < cachedAuthExpiresAt) {
    return cachedAuthToken;
  }

  const customerId = (process.env.MESSAGECENTRAL_CUSTOMER_ID || '').trim();
  if (!customerId) throw new Error('MESSAGECENTRAL_CUSTOMER_ID is not configured');

  const url = new URL(`${MC_BASE}/auth/v1/authentication/token`);
  url.searchParams.set('customerId', customerId);
  url.searchParams.set('key', directKey);
  url.searchParams.set('scope', 'NEW');

  const res = await fetch(url.toString(), { headers: { accept: '*/*' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    throw new Error(data?.message || data?.error || `Message Central auth failed (${res.status})`);
  }
  cachedAuthToken = String(data.token);
  cachedAuthExpiresAt = Date.now() + 20 * 60 * 1000;
  return cachedAuthToken;
}

async function sendVerifyNowOtp(mobile) {
  const countryCode = (process.env.MESSAGECENTRAL_COUNTRY_CODE || '91').trim();
  const otpLength = (process.env.MESSAGECENTRAL_OTP_LENGTH || '6').trim();

  const attemptSend = async (forceRefresh) => {
    const token = await getMessageCentralAuthToken(forceRefresh);
    const url = new URL(`${MC_BASE}/verification/v3/send`);
    url.searchParams.set('countryCode', countryCode);
    url.searchParams.set('flowType', 'SMS');
    url.searchParams.set('mobileNumber', mobile);
    if (otpLength) {
      url.searchParams.set('otpLength', otpLength);
    }

    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { authToken: token, accept: '*/*' },
    });
    const body = await res.json().catch(() => ({}));
    return { res, body };
  };

  let { res, body } = await attemptSend(false);
  if (res.status === 401 && !(process.env.MESSAGECENTRAL_KEY || '').trim().startsWith('MC_')) {
    ({ res, body } = await attemptSend(true));
  }

  const verificationId = body?.data?.verificationId ? String(body.data.verificationId) : '';
  const codeNum = Number(body?.responseCode ?? res.status);
  if (!res.ok || (codeNum !== 200 && codeNum !== 700 && codeNum !== 800) || !verificationId) {
    throw new Error(body?.data?.errorMessage || body?.message || `Failed to send OTP via Message Central (${res.status})`);
  }
  return { verificationId };
}

async function validateVerifyNowOtp(verificationId, code) {
  const attemptValidate = async (forceRefresh) => {
    const token = await getMessageCentralAuthToken(forceRefresh);
    const url = new URL(`${MC_BASE}/verification/v3/validateOtp`);
    url.searchParams.set('verificationId', verificationId);
    url.searchParams.set('code', code);

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: { authToken: token, accept: '*/*' },
    });
    const body = await res.json().catch(() => ({}));
    return { res, body };
  };

  let { res, body } = await attemptValidate(false);
  if (res.status === 401 && !(process.env.MESSAGECENTRAL_KEY || '').trim().startsWith('MC_')) {
    ({ res, body } = await attemptValidate(true));
  }

  const status = String(body?.data?.verificationStatus || '').toUpperCase();
  return {
    verified: res.ok && Number(body?.responseCode) === 200 && status === 'VERIFICATION_COMPLETED',
    message: body?.data?.errorMessage || body?.message || 'Incorrect or expired OTP',
  };
}

export async function handler(event) {
  const method = (event?.requestContext?.http?.method || event?.httpMethod || 'POST').toUpperCase();
  if (method === 'OPTIONS') {
    return json(204, {});
  }
  if (method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  const rawPath = String(event?.rawPath || event?.path || '/').toLowerCase();
  let body = {};
  try {
    body = event?.body ? JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : {};
  } catch {
    return json(400, { error: 'Invalid JSON request body' });
  }

  const serverSecret = (process.env.OTP_SERVER_SECRET || '').trim();
  if (!serverSecret) {
    return json(500, { error: 'OTP_SERVER_SECRET is not configured' });
  }

  try {
    if (rawPath.endsWith('/send')) {
      const mobile = String(body.mobile || '').replace(/\D/g, '');
      const purpose = body.purpose === 'citizen_recover' ? 'citizen_recover' : 'citizen_register';
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        return json(400, { error: 'Valid 10-digit Indian mobile number required' });
      }

      const prep = await callAmplifyRpc('rpc_otp_mc_prepare', {
        p_mobile: mobile,
        p_purpose: purpose,
        p_server_secret: serverSecret,
      });

      if (prep.bypass) {
        return json(200, {
          ok: true,
          provider: 'bypass',
          expiresInSeconds: 300,
          bypassOtp: true,
          devOtp: prep.devOtp,
        });
      }

      const sent = await sendVerifyNowOtp(mobile);
      await callAmplifyRpc('rpc_otp_mc_record', {
        p_mobile: mobile,
        p_purpose: purpose,
        p_verification_id: sent.verificationId,
        p_server_secret: serverSecret,
      });

      return json(200, {
        ok: true,
        provider: 'messagecentral',
        expiresInSeconds: 300,
      });
    }

    if (rawPath.endsWith('/verify')) {
      const mobile = String(body.mobile || '').replace(/\D/g, '');
      const otp = String(body.otp || '').trim();
      const name = typeof body.name === 'string' ? body.name.trim() : null;
      const wardId = typeof body.wardId === 'number' ? body.wardId : null;
      const pin = typeof body.pin === 'string' ? body.pin.trim() : null;
      const purpose = body.purpose === 'citizen_recover' ? 'citizen_recover' : 'citizen_register';

      if (!/^[6-9]\d{9}$/.test(mobile) || !/^\d{4,6}$/.test(otp)) {
        return json(400, { error: 'Valid mobile number and 4-6 digit OTP required' });
      }

      const lookup = await callAmplifyRpc('rpc_otp_mc_lookup', {
        p_mobile: mobile,
        p_server_secret: serverSecret,
      });

      if (!lookup.found) {
        return json(400, { error: 'OTP expired or not requested' });
      }

      if (lookup.bypass) {
        if (otp !== String(lookup.bypassCode || '123456')) {
          return json(401, { error: 'Incorrect OTP' });
        }
      } else {
        if (Number(lookup.attempts || 0) >= 5) {
          return json(429, { error: 'Too many invalid OTP attempts. Request a new OTP.' });
        }
        if (!lookup.verificationId) {
          return json(400, { error: 'OTP session missing verification reference' });
        }
        const check = await validateVerifyNowOtp(String(lookup.verificationId), otp);
        if (!check.verified) {
          await callAmplifyRpc('rpc_otp_mc_fail', {
            p_session_id: lookup.sessionId,
            p_server_secret: serverSecret,
          }).catch(() => {});
          return json(401, { error: 'Incorrect or expired OTP' });
        }
      }

      const completed = await callAmplifyRpc('rpc_otp_mc_complete', {
        p_mobile: mobile,
        p_session_id: lookup.sessionId || null,
        p_name: name,
        p_ward_id: wardId,
        p_pin: pin,
        p_purpose: purpose,
        p_server_secret: serverSecret,
      });

      return json(200, completed);
    }

    return json(404, { error: 'Unsupported OTP route. Use /otp/send or /otp/verify.' });
  } catch (err) {
    const statusCode = Number(err?.statusCode) || 500;
    return json(statusCode, {
      error: err instanceof Error ? err.message : 'OTP service failed',
    });
  }
}
