import { env } from '../config/env.js';

export interface SmsSendResult {
  sent: boolean;
  provider: string;
  verificationId?: string;
  devOtp?: string;
}

const MC_BASE = 'https://cpaas.messagecentral.com';
let mcCachedToken = '';
let mcTokenExpiresAt = 0;

async function getMessageCentralAuthToken(forceRefresh = false): Promise<string> {
  const key = env.messageCentralKey.trim();
  if (!key) {
    throw new Error('MESSAGECENTRAL_KEY is not configured');
  }
  if (key.startsWith('MC_')) {
    return key;
  }
  if (!forceRefresh && mcCachedToken && Date.now() < mcTokenExpiresAt) {
    return mcCachedToken;
  }
  if (!env.messageCentralCustomerId.trim()) {
    throw new Error('MESSAGECENTRAL_CUSTOMER_ID is not configured');
  }

  const url = new URL(`${MC_BASE}/auth/v1/authentication/token`);
  url.searchParams.set('customerId', env.messageCentralCustomerId.trim());
  url.searchParams.set('key', key);
  url.searchParams.set('scope', 'NEW');

  const res = await fetch(url.toString(), { headers: { accept: '*/*' } });
  const data = (await res.json().catch(() => ({}))) as { token?: string; message?: string };
  if (!res.ok || !data?.token) {
    throw new Error(data?.message || `Message Central auth failed (${res.status})`);
  }
  mcCachedToken = data.token;
  mcTokenExpiresAt = Date.now() + 20 * 60 * 1000;
  return mcCachedToken;
}

/**
 * Dispatches DLT-registered Indian OTP SMS via Message Central / MSG91 / Fast2SMS,
 * or falls back cleanly to console logging when SMS_PROVIDER=mock.
 */
export async function sendOtpSms(mobile: string, otp?: string): Promise<SmsSendResult> {
  if (env.smsProvider === 'messagecentral') {
    const attemptSend = async (forceRefresh: boolean) => {
      const authToken = await getMessageCentralAuthToken(forceRefresh);
      const url = new URL(`${MC_BASE}/verification/v3/send`);
      url.searchParams.set('countryCode', env.messageCentralCountryCode || '91');
      url.searchParams.set('flowType', 'SMS');
      url.searchParams.set('mobileNumber', mobile);
      if (env.messageCentralOtpLength) {
        url.searchParams.set('otpLength', env.messageCentralOtpLength);
      }
      const res = await fetch(url.toString(), {
        method: 'POST',
        headers: { authToken, accept: '*/*' },
      });
      const body = (await res.json().catch(() => ({}))) as {
        responseCode?: number;
        message?: string;
        data?: { verificationId?: string | number; errorMessage?: string | null };
      };
      return { res, body };
    };

    let { res, body } = await attemptSend(false);
    if (res.status === 401 && !env.messageCentralKey.trim().startsWith('MC_')) {
      ({ res, body } = await attemptSend(true));
    }

    const verificationId = body?.data?.verificationId ? String(body.data.verificationId) : '';
    const codeNum = Number(body?.responseCode ?? res.status);
    if (!res.ok || (codeNum !== 200 && codeNum !== 700 && codeNum !== 800) || !verificationId) {
      throw new Error(
        body?.data?.errorMessage || body?.message || `Message Central error (${res.status})`
      );
    }
    return { sent: true, provider: 'messagecentral', verificationId };
  }

  if (env.smsProvider === 'mock' || !env.smsApiKey) {
    console.log(`[MOCK SMS] To +91-${mobile}: Your Maihar Nagar Palika Seva OTP is ${otp || ''}`);
    return {
      sent: true,
      provider: 'mock',
      devOtp: env.nodeEnv !== 'production' ? otp : undefined,
    };
  }

  if (env.smsProvider === 'msg91') {
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: env.smsApiKey,
      },
      body: JSON.stringify({
        template_id: env.smsDltTemplateId,
        mobile: `91${mobile}`,
        otp,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`MSG91 error (${res.status}): ${body}`);
    }
    return { sent: true, provider: 'msg91' };
  }

  if (env.smsProvider === 'fast2sms') {
    const url = new URL('https://www.fast2sms.com/dev/bulkV2');
    url.searchParams.set('authorization', env.smsApiKey);
    url.searchParams.set('route', 'dlt');
    url.searchParams.set('sender_id', env.smsSenderId);
    url.searchParams.set('message', env.smsDltTemplateId);
    url.searchParams.set('variables_values', otp || '');
    url.searchParams.set('numbers', mobile);

    const res = await fetch(url.toString());
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Fast2SMS error (${res.status}): ${body}`);
    }
    return { sent: true, provider: 'fast2sms' };
  }

  throw new Error(`Unsupported SMS_PROVIDER: ${env.smsProvider}`);
}

export async function verifyMessageCentralOtp(verificationId: string, code: string): Promise<boolean> {
  const attemptValidate = async (forceRefresh: boolean) => {
    const authToken = await getMessageCentralAuthToken(forceRefresh);
    const url = new URL(`${MC_BASE}/verification/v3/validateOtp`);
    url.searchParams.set('verificationId', verificationId);
    url.searchParams.set('code', code);

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: { authToken, accept: '*/*' },
    });
    const body = (await res.json().catch(() => ({}))) as {
      responseCode?: number;
      data?: { verificationStatus?: string };
    };
    return { res, body };
  };

  let { res, body } = await attemptValidate(false);
  if (res.status === 401 && !env.messageCentralKey.trim().startsWith('MC_')) {
    ({ res, body } = await attemptValidate(true));
  }

  return (
    res.ok &&
    Number(body?.responseCode) === 200 &&
    String(body?.data?.verificationStatus || '').toUpperCase() === 'VERIFICATION_COMPLETED'
  );
}
