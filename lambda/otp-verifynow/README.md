# Message Central VerifyNow OTP Lambda (Option A)

Zero-dependency **Node.js 22.x** AWS Lambda Function URL handler that connects Message Central VerifyNow v3 SMS OTP to the Amplify PostgreSQL RPC backend without exposing secrets in client builds.

## Required Lambda Environment Variables
| Variable | Example / Notes |
|---|---|
| `MESSAGECENTRAL_CUSTOMER_ID` | `C-XXXXXXXXXXXXXXX` |
| `MESSAGECENTRAL_KEY` | `MC_...` API authToken or Base64 password |
| `MESSAGECENTRAL_COUNTRY_CODE` | `91` |
| `MESSAGECENTRAL_OTP_LENGTH` | `6` |
| `AMPLIFY_BACKEND_URL` | `https://<branch>.backend.amplify.app` |
| `AMPLIFY_API_KEY` | Amplify publishable `apikey` for that branch |
| `OTP_SERVER_SECRET` | Value from PostgreSQL `SELECT otp_server_secret FROM app_settings WHERE id = 1;` |

## Frontend `.env` Wiring
Set `VITE_OTP_API_URL` to your Lambda Function URL (without trailing slash):
```env
VITE_OTP_API_URL=https://<id>.lambda-url.ap-south-1.on.aws
```
When testing QA OTP bypass (`otp_bypass_enabled = TRUE` in `app_settings`), the Lambda automatically respects the database bypass setting and returns `devOtp` without sending an SMS. Set `UPDATE app_settings SET otp_bypass_enabled = FALSE WHERE id = 1;` (and `VITE_BYPASS_OTP=false`) to switch live to Message Central SMS.
