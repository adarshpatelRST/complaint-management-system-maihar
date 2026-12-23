import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigins: (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl:
    process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/maihar_nagar_palika',
  pgSsl: process.env.PG_SSL === 'true',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-production',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-production',
  jwtAccessExpires: process.env.JWT_ACCESS_EXPIRES || '15m',
  jwtRefreshExpires: process.env.JWT_REFRESH_EXPIRES || '30d',
  smsProvider: (process.env.SMS_PROVIDER || 'mock').toLowerCase() as
    | 'mock'
    | 'msg91'
    | 'fast2sms'
    | 'messagecentral',
  smsApiKey: process.env.SMS_API_KEY || '',
  smsSenderId: process.env.SMS_SENDER_ID || 'MHRNPL',
  smsDltTemplateId: process.env.SMS_DLT_TEMPLATE_ID || '',
  messageCentralCustomerId: process.env.MESSAGECENTRAL_CUSTOMER_ID || '',
  messageCentralKey: process.env.MESSAGECENTRAL_KEY || process.env.MESSAGECENTRAL_AUTH_TOKEN || '',
  messageCentralCountryCode: process.env.MESSAGECENTRAL_COUNTRY_CODE || '91',
  messageCentralOtpLength: process.env.MESSAGECENTRAL_OTP_LENGTH || '6',
  nominatimUrl: process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org',
  nominatimUserAgent: process.env.NOMINATIM_USER_AGENT || 'MaiharNagarPalikaSeva/1.0',
  bypassOtp:
    process.env.BYPASS_OTP === 'true' && (process.env.NODE_ENV || 'development') !== 'production',
  bypassOtpCode: (process.env.BYPASS_OTP_CODE || '123456').trim() || '123456',
};
