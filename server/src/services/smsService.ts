import { env } from '../config/env.js';

export interface SmsSendResult {
  sent: boolean;
  provider: string;
  devOtp?: string;
}

/**
 * Dispatches DLT-registered Indian OTP SMS via MSG91 / Fast2SMS,
 * or falls back cleanly to console logging when SMS_PROVIDER=mock.
 */
export async function sendOtpSms(mobile: string, otp: string): Promise<SmsSendResult> {
  if (env.smsProvider === 'mock' || !env.smsApiKey) {
    console.log(`[MOCK SMS] To +91-${mobile}: Your Maihar Nagar Palika Seva OTP is ${otp}`);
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
    url.searchParams.set('variables_values', otp);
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
