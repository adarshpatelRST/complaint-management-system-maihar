import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  LogIn,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { WARDS } from '../../constants';
import { BYPASS_OTP, BYPASS_OTP_CODE, CAN_SWITCH_PORTAL } from '../../config/appFlavor';
import {
  apiClient,
  CitizenOtpPurpose,
  isAccountDeletedError,
  isLiveApiEnabled,
} from '../../services/apiClient';
import { UI } from '../../theme/tokens';
import { useApp } from '../../store/AppContext';

interface OnboardingViewProps {
  initialTab?: 'login' | 'register';
  onBack?: () => void;
}

function generateSixDigitOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  initialTab = 'login',
  onBack,
}) => {
  const {
    language,
    setLanguage,
    t,
    findCitizenByMobile,
    loginCitizen,
    registerCitizen,
    recoverCitizen,
    setAppMode,
    showToast,
  } = useApp();

  const [authTab, setAuthTab] = useState<'login' | 'register'>(initialTab);
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [otpPurpose, setOtpPurpose] = useState<CitizenOtpPurpose>('citizen_register');
  const [recoverPromptMobile, setRecoverPromptMobile] = useState<string | null>(null);
  const [mobile, setMobile] = useState('');
  const [name, setName] = useState('');
  const [ward, setWard] = useState<number>(WARDS[0]?.id || 1);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [otp, setOtp] = useState('');
  const [sessionOtp, setSessionOtp] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [timer, setTimer] = useState(30);

  useEffect(() => {
    setAuthTab(initialTab);
    setOtpPurpose('citizen_register');
    setRecoverPromptMobile(null);
    setStep('form');
    setError('');
    setOtp('');
    setSessionOtp('');
    setMobile('');
    setPin('');
    setConfirmPin('');
    setShowPin(false);
  }, [initialTab]);

  useEffect(() => {
    if (step !== 'otp' || timer <= 0) return;
    const id = window.setInterval(() => {
      setTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [step, timer]);

  const switchAuthTab = (tab: 'login' | 'register', preserveMobile = false) => {
    setAuthTab(tab);
    setOtpPurpose('citizen_register');
    setRecoverPromptMobile(null);
    setStep('form');
    setError('');
    setOtp('');
    setSessionOtp('');
    if (!preserveMobile) {
      setMobile('');
    }
    setName('');
    setPin('');
    setConfirmPin('');
    setShowPin(false);
  };

  const dispatchOtp = async (
    cleanedMobile: string,
    purpose: CitizenOtpPurpose = 'citizen_register'
  ) => {
    if (isLiveApiEnabled()) {
      const res = await apiClient.sendCitizenOtp(cleanedMobile, purpose);
      if (res.devOtp) {
        setSessionOtp(res.devOtp);
        showToast(
          language === 'hi' ? `OTP भेजा गया: ${res.devOtp}` : `OTP Sent: ${res.devOtp}`,
          `${t.otpSentTo} +91 ${cleanedMobile}`,
          'SMS'
        );
      } else {
        showToast(
          language === 'hi' ? 'SMS OTP भेजा गया' : 'SMS OTP Sent',
          `${t.otpSentTo} +91 ${cleanedMobile}`,
          'SMS'
        );
      }
      return;
    }

    const generated = generateSixDigitOtp();
    setSessionOtp(generated);
    showToast(
      language === 'hi' ? `सत्यापन OTP: ${generated}` : `Verification OTP: ${generated}`,
      `${t.otpSentTo} +91 ${cleanedMobile}`,
      'SMS'
    );
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = mobile.replace(/\D/g, '');
    const cleanPin = pin.trim();
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError(t.errInvalidMobile);
      return;
    }

    setRecoverPromptMobile(null);

    // Login uses mobile + PIN directly (never OTP)
    if (authTab === 'login') {
      if (!/^\d{4}$/.test(cleanPin)) {
        setError(t.errInvalidCitizenPin);
        return;
      }

      setError('');
      setIsSubmitting(true);
      try {
        if (isLiveApiEnabled()) {
          const verifiedCitizen = await apiClient.loginCitizenWithPin(cleaned, cleanPin);
          loginCitizen(verifiedCitizen.mobile, cleanPin, {
            name: verifiedCitizen.name,
            ward: verifiedCitizen.ward,
          });
          return;
        }

        const res = loginCitizen(cleaned, cleanPin);
        if (!res.ok) {
          if (res.deletedAccount) {
            setRecoverPromptMobile(cleaned);
          } else if (res.error) {
            setError(res.error);
          }
        }
      } catch (err) {
        if (isAccountDeletedError(err)) {
          setRecoverPromptMobile(cleaned);
          setError('');
        } else {
          setError(err instanceof Error ? err.message : t.errInvalidCitizenPin);
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Sign Up: validate profile + 4-digit PIN, then send OTP
    if (name.trim().length < 2) {
      setError(t.errInvalidName);
      return;
    }
    if (!/^\d{4}$/.test(cleanPin)) {
      setError(t.errInvalidCitizenPin);
      return;
    }
    if (cleanPin !== confirmPin.trim()) {
      setError(t.errCitizenPinMismatch);
      return;
    }
    if (!isLiveApiEnabled() && findCitizenByMobile(cleaned)) {
      setError(t.errCitizenAlreadyExists);
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      setMobile(cleaned);
      setOtpPurpose('citizen_register');

      if (BYPASS_OTP) {
        if (!isLiveApiEnabled()) {
          registerCitizen(cleaned, name.trim(), ward, cleanPin);
          return;
        }

        try {
          const verifiedCitizen = await apiClient.verifyCitizenOtp({
            mobile: cleaned,
            otp: BYPASS_OTP_CODE,
            name: name.trim(),
            wardId: ward,
            pin: cleanPin,
            purpose: 'citizen_register',
          });
          registerCitizen(verifiedCitizen.mobile, verifiedCitizen.name, verifiedCitizen.ward, cleanPin);
          return;
        } catch (bypassErr) {
          // If backend doesn't have BYPASS_OTP=true enabled, fall back to normal OTP step
          const msg = bypassErr instanceof Error ? bypassErr.message : '';
          if (!msg.toLowerCase().includes('otp expired or not requested')) {
            throw bypassErr;
          }
        }
      }

      await dispatchOtp(cleaned, 'citizen_register');
      setStep('otp');
      setTimer(30);
      setOtp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errInvalidMobile);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartRecovery = async () => {
    const cleaned = (recoverPromptMobile || mobile).replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError(t.errInvalidMobile);
      return;
    }

    const recoveryPin = /^\d{4}$/.test(pin.trim()) ? pin.trim() : undefined;
    setError('');
    setIsSubmitting(true);
    try {
      setMobile(cleaned);
      setOtpPurpose('citizen_recover');

      if (BYPASS_OTP) {
        if (!isLiveApiEnabled()) {
          const res = recoverCitizen(cleaned, recoveryPin);
          if (!res.ok && res.error) {
            setError(res.error);
          }
          return;
        }

        try {
          const recoveredCitizen = await apiClient.verifyCitizenOtp({
            mobile: cleaned,
            otp: BYPASS_OTP_CODE,
            ...(recoveryPin ? { pin: recoveryPin } : {}),
            purpose: 'citizen_recover',
          });
          recoverCitizen(recoveredCitizen.mobile, recoveryPin, {
            name: recoveredCitizen.name,
            ward: recoveredCitizen.ward,
          });
          return;
        } catch (bypassErr) {
          const msg = bypassErr instanceof Error ? bypassErr.message : '';
          if (!msg.toLowerCase().includes('otp expired or not requested')) {
            throw bypassErr;
          }
        }
      }

      await dispatchOtp(cleaned, 'citizen_recover');
      setRecoverPromptMobile(null);
      setStep('otp');
      setTimer(30);
      setOtp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errInvalidMobile);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (timer > 0 || isSubmitting) return;
    setIsSubmitting(true);
    setError('');
    try {
      await dispatchOtp(mobile, otpPurpose);
      setTimer(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errInvalidOtp);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.trim();
    const cleanPin = pin.trim();
    if (cleanOtp.length < 4) {
      setError(t.errInvalidOtp);
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      if (isLiveApiEnabled()) {
        const verifiedCitizen = await apiClient.verifyCitizenOtp({
          mobile,
          otp: cleanOtp,
          purpose: otpPurpose,
          ...(otpPurpose === 'citizen_register'
            ? { name: name.trim(), wardId: ward, pin: cleanPin }
            : /^\d{4}$/.test(cleanPin)
            ? { pin: cleanPin }
            : {}),
        });
        if (verifiedCitizen.recovered || otpPurpose === 'citizen_recover') {
          recoverCitizen(
            verifiedCitizen.mobile,
            /^\d{4}$/.test(cleanPin) ? cleanPin : undefined,
            {
              name: verifiedCitizen.name,
              ward: verifiedCitizen.ward,
            }
          );
        } else {
          registerCitizen(verifiedCitizen.mobile, verifiedCitizen.name, verifiedCitizen.ward, cleanPin);
        }
        return;
      }

      if (!sessionOtp || cleanOtp !== sessionOtp) {
        setError(t.errInvalidOtp);
        return;
      }

      if (otpPurpose === 'citizen_recover') {
        const res = recoverCitizen(mobile, /^\d{4}$/.test(cleanPin) ? cleanPin : undefined);
        if (!res.ok && res.error) {
          setError(res.error);
        }
      } else {
        registerCitizen(mobile, name.trim(), ward, cleanPin);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.errInvalidOtp);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto phone-scroll bg-[var(--mnp-surface)] flex flex-col">
      {/* Minimal Top Bar with Back & Language Switch */}
      <div className="px-4 pt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={t.back}
              className="min-h-[44px] min-w-[40px] -ml-2 flex items-center justify-center rounded-full text-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-soft)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mnp-primary)]"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <span className="text-xs font-bold text-[var(--mnp-primary)] tracking-tight truncate">
            {t.appName}
          </span>
        </div>
        <div className="inline-flex rounded-full bg-[var(--mnp-surface-muted)] p-0.5 border border-[var(--mnp-border)]">
          <button
            type="button"
            onClick={() => setLanguage('hi')}
            className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition-colors ${
              language === 'hi'
                ? 'bg-[var(--mnp-primary)] text-white'
                : 'text-[var(--mnp-text-secondary)]'
            }`}
          >
            हिन्दी
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`min-h-[34px] px-3 rounded-full text-xs font-bold transition-colors ${
              language === 'en'
                ? 'bg-[var(--mnp-primary)] text-white'
                : 'text-[var(--mnp-text-secondary)]'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* Clean Airy Center Content */}
      <div className="px-5 pt-5 pb-6 flex-1 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          {/* Clean Emblem + Centered Title */}
          <div className="text-center space-y-2.5">
            <div className="w-16 h-16 mx-auto rounded-full bg-[var(--mnp-primary-soft)] flex items-center justify-center shadow-xs">
              <Landmark className="w-8 h-8 text-[var(--mnp-primary)]" />
            </div>
            <div className="space-y-1">
              <h1 className="text-[21px] font-bold text-[var(--mnp-text)] leading-tight">
                {step === 'otp'
                  ? t.otpTitle
                  : authTab === 'login'
                  ? t.citizenLoginTitle
                  : t.citizenRegisterTitle}
              </h1>
              <p className="text-xs text-[var(--mnp-text-muted)] max-w-[280px] mx-auto leading-relaxed">
                {step === 'otp'
                  ? otpPurpose === 'citizen_recover'
                    ? `${t.recoverOtpSubtitle} +91 ${mobile}`
                    : `${t.otpSentTo} +91 ${mobile}`
                  : authTab === 'login'
                  ? t.citizenLoginHint
                  : t.citizenRegisterHint}
              </p>
            </div>
          </div>

          {/* Login / Sign Up Segmented Pill */}
          {step === 'form' && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[12px] bg-[var(--mnp-surface-muted)]">
              <button
                type="button"
                onClick={() => switchAuthTab('login')}
                className={`min-h-[42px] rounded-[10px] text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  authTab === 'login'
                    ? 'bg-[var(--mnp-primary)] text-white shadow-sm'
                    : 'text-[var(--mnp-text-secondary)] hover:text-[var(--mnp-text)]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t.citizenLoginTab}</span>
              </button>
              <button
                type="button"
                onClick={() => switchAuthTab('register')}
                className={`min-h-[42px] rounded-[10px] text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  authTab === 'register'
                    ? 'bg-[var(--mnp-primary)] text-white shadow-sm'
                    : 'text-[var(--mnp-text-secondary)] hover:text-[var(--mnp-text)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{t.citizenRegisterTab}</span>
              </button>
            </div>
          )}

          {step === 'form' ? (
            <form onSubmit={handleFormSubmit} className="space-y-3.5">
              {/* Mobile Input */}
              <div className="flex items-center rounded-[12px] border border-[var(--mnp-border-strong)] bg-[var(--mnp-input-bg)] shadow-xs overflow-hidden focus-within:bg-[var(--mnp-surface)] focus-within:border-[var(--mnp-primary)] focus-within:ring-2 focus-within:ring-[var(--mnp-primary)]/20">
                <span className="pl-3.5 pr-2.5 text-sm font-bold text-[var(--mnp-primary)] flex items-center gap-1.5 shrink-0">
                  <Phone className="w-4 h-4" />
                  <span className="text-[var(--mnp-text-secondary)]">+91</span>
                </span>
                <input
                  id="onboard-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value.replace(/\D/g, ''));
                    setError('');
                    setRecoverPromptMobile(null);
                  }}
                  placeholder={t.mobilePlaceholder}
                  aria-label={t.mobilePlaceholder}
                  className="flex-1 min-h-[50px] pr-3.5 text-sm bg-transparent text-[var(--mnp-text)] placeholder:text-[var(--mnp-text-muted)] outline-none tabular-nums"
                />
              </div>

              {authTab === 'register' && (
                <>
                  <div className="relative">
                    <User className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="onboard-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setError('');
                      }}
                      placeholder={t.namePlaceholder}
                      aria-label={t.yourName}
                      className={`${UI.input} pl-10 min-h-[50px] shadow-xs`}
                    />
                  </div>

                  <div className="relative">
                    <MapPin className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      id="onboard-ward"
                      value={ward}
                      onChange={(e) => setWard(Number(e.target.value))}
                      aria-label={t.selectWard}
                      className={`${UI.input} pl-10 min-h-[50px] shadow-xs`}
                    >
                      {WARDS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {language === 'hi' ? w.nameHi : w.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* 4-digit PIN (entered for Login or created during Sign Up) */}
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="onboard-pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setError('');
                  }}
                  placeholder={
                    authTab === 'login' ? t.citizenPinPlaceholder : t.citizenCreatePinPlaceholder
                  }
                  aria-label={
                    authTab === 'login' ? t.citizenPinPlaceholder : t.citizenCreatePinPlaceholder
                  }
                  className={`${UI.input} pl-10 pr-11 min-h-[50px] shadow-xs tabular-nums tracking-widest`}
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[var(--mnp-text-muted)] hover:text-[var(--mnp-primary)]"
                >
                  {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {authTab === 'register' && (
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[var(--mnp-primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="onboard-confirm-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="new-password"
                    value={confirmPin}
                    onChange={(e) => {
                      setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setError('');
                    }}
                    placeholder={t.citizenConfirmPinPlaceholder}
                    aria-label={t.citizenConfirmPinPlaceholder}
                    className={`${UI.input} pl-10 min-h-[50px] shadow-xs tabular-nums tracking-widest`}
                  />
                </div>
              )}

              {error && (
                <p className={UI.errorText} role="alert">
                  {error}
                </p>
              )}

              {recoverPromptMobile && (
                <div
                  role="region"
                  aria-label={t.accountDeletedNoticeTitle}
                  className="rounded-[12px] border border-[var(--mnp-primary)]/35 bg-[var(--mnp-primary-soft)] p-3.5 space-y-2.5"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[var(--mnp-primary)]">
                      {t.accountDeletedNoticeTitle}
                    </p>
                    <p className="text-[11px] text-[var(--mnp-text-secondary)] leading-relaxed">
                      {t.accountDeletedNoticeBody}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleStartRecovery}
                      className={`${UI.btnPrimary} min-h-[42px] px-3 text-xs flex items-center justify-center gap-1.5 disabled:opacity-60`}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.recoverAccountBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => switchAuthTab('register', true)}
                      className={`${UI.btnOutline} min-h-[42px] px-3 text-xs flex items-center justify-center gap-1.5 disabled:opacity-60`}
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.createNewAccountBtn}</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`${UI.btnPrimary} w-full min-h-[50px] flex items-center justify-center gap-2 disabled:opacity-60`}
              >
                <span>
                  {authTab === 'login'
                    ? t.citizenLoginTab
                    : BYPASS_OTP
                      ? t.citizenRegisterTab
                      : t.sendOtp}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {BYPASS_OTP && authTab === 'register' && (
                <p className="text-[11px] text-center font-semibold text-[var(--mnp-primary)] bg-[var(--mnp-primary-soft)] rounded-[10px] px-3 py-2">
                  {language === 'hi'
                    ? 'QA / Dev मोड: पंजीकरण पर OTP सत्यापन बाईपास सक्रिय है'
                    : 'QA / Dev Mode: Sign up OTP bypass enabled via VITE_BYPASS_OTP'}
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="rounded-[12px] bg-[var(--mnp-primary-soft)] px-4 py-2.5 text-center">
                <p className="text-xs font-bold text-[var(--mnp-primary)]">{t.otpDemoHint}</p>
              </div>

              <input
                id="onboard-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="• • • • • •"
                aria-label="OTP"
                autoFocus
                className={`${UI.input} min-h-[54px] text-center text-xl font-bold tracking-[0.4em] tabular-nums shadow-xs`}
              />

              {error && (
                <p className={UI.errorText} role="alert">
                  {error}
                </p>
              )}

              {recoverPromptMobile && (
                <div
                  role="region"
                  aria-label={t.accountDeletedNoticeTitle}
                  className="rounded-[12px] border border-[var(--mnp-primary)]/35 bg-[var(--mnp-primary-soft)] p-3.5 space-y-2.5"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-[var(--mnp-primary)]">
                      {t.accountDeletedNoticeTitle}
                    </p>
                    <p className="text-[11px] text-[var(--mnp-text-secondary)] leading-relaxed">
                      {t.accountDeletedNoticeBody}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleStartRecovery}
                      className={`${UI.btnPrimary} min-h-[42px] px-3 text-xs flex items-center justify-center gap-1.5 disabled:opacity-60`}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.recoverAccountBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => switchAuthTab('register', true)}
                      className={`${UI.btnOutline} min-h-[42px] px-3 text-xs flex items-center justify-center gap-1.5 disabled:opacity-60`}
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.createNewAccountBtn}</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`${UI.btnPrimary} w-full min-h-[50px] flex items-center justify-center gap-2 disabled:opacity-60`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.verifyOtp}</span>
              </button>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep('form');
                    setError('');
                  }}
                  className="min-h-[44px] px-2 text-xs font-bold text-[var(--mnp-text-secondary)] hover:text-[var(--mnp-primary)]"
                >
                  {t.changeNumber}
                </button>

                <button
                  type="button"
                  disabled={timer > 0 || isSubmitting}
                  onClick={handleResend}
                  className={`min-h-[44px] px-3 rounded-[10px] text-xs font-bold flex items-center gap-1.5 tabular-nums ${
                    timer > 0
                      ? 'text-[var(--mnp-text-muted)] cursor-not-allowed'
                      : 'text-[var(--mnp-primary)] hover:bg-[var(--mnp-primary-soft)]'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{timer > 0 ? `${t.resendIn} ${timer}s` : t.resendOtp}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Clean Bottom Portal Link */}
        {CAN_SWITCH_PORTAL && (
          <div className="pt-2 border-t border-[var(--mnp-border)]">
            <button
              type="button"
              onClick={() => setAppMode('officer')}
              className="w-full min-h-[48px] px-4 rounded-[12px] bg-[var(--mnp-primary-soft)] text-[var(--mnp-primary)] text-xs font-bold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.switchToEmployeeLogin}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
