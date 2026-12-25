import { API_CONFIG, isAmplifyBackendMode } from '../config/appFlavor';
import {
  AchievementItem,
  AppNotification,
  CitizenProfile,
  Complaint,
  Employee,
  JcbBooking,
  NewsItem,
  Notice,
  TempleLiveFeed,
  WaterTankerBooking,
} from '../types';

const TOKEN_STORAGE_KEY = 'maihar_auth_tokens_v1';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  userType?: 'citizen' | 'employee';
}

export function getTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthTokens) : null;
  } catch {
    return null;
  }
}

export function setTokens(tokens: AuthTokens | null) {
  try {
    if (!tokens) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    }
  } catch {
    // Reclaim quota from legacy bloated state snapshots so auth tokens always persist
    if (tokens) {
      try {
        localStorage.removeItem('maihar_nagar_palika_demo_v7');
        localStorage.removeItem('maihar_nagar_palika_portal_v1');
        localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
      } catch {
        // Ignore storage quota errors
      }
    }
  }
}

export function isLiveApiEnabled(): boolean {
  return Boolean(API_CONFIG.baseUrl && API_CONFIG.baseUrl.trim().length > 0);
}

function getApiOrigin(): string {
  const base = API_CONFIG.baseUrl.trim().replace(/\/+$/, '');
  return base.replace(/\/(v1|rest)$/i, '');
}

const PG_MEDIA_PREFIX = 'pgmedia://';
const pgMediaCache = new Map<string, string>();
const dataUrlToPgMedia = new Map<string, string>();

function normalizePgMediaRef(value?: string): string | undefined {
  if (!value) return value;
  return dataUrlToPgMedia.get(value) || value;
}

async function hydratePgMedia<T extends Record<string, unknown>>(
  items: T[],
  fields: string[]
): Promise<T[]> {
  if (!isAmplifyBackendMode() || !items.length) return items;

  const missingIds = new Set<string>();
  const collectRef = (val: unknown) => {
    if (typeof val === 'string' && val.startsWith(PG_MEDIA_PREFIX)) {
      if (!pgMediaCache.has(val)) {
        missingIds.add(val.slice(PG_MEDIA_PREFIX.length));
      }
    }
  };
  for (const item of items) {
    for (const f of fields) {
      const val = item[f];
      if (Array.isArray(val)) {
        val.forEach(collectRef);
      } else {
        collectRef(val);
      }
    }
  }

  if (missingIds.size > 0) {
    try {
      const res = await amplifyRpc<{ items: { id: string; dataUrl: string }[] }>(
        'rpc_get_media_batch',
        { p_ids: Array.from(missingIds) }
      );
      for (const m of res.items || []) {
        const ref = `${PG_MEDIA_PREFIX}${m.id}`;
        if (m.dataUrl) {
          pgMediaCache.set(ref, m.dataUrl);
          dataUrlToPgMedia.set(m.dataUrl, ref);
        }
      }
    } catch {
      // Non-fatal if an image fails to hydrate
    }
  }

  return items.map((item) => {
    let changed = false;
    const copy: Record<string, unknown> = { ...item };
    for (const f of fields) {
      const val = copy[f];
      if (Array.isArray(val)) {
        let arrChanged = false;
        const nextArr = val.map((entry) => {
          if (typeof entry === 'string' && entry.startsWith(PG_MEDIA_PREFIX)) {
            const resolved = pgMediaCache.get(entry);
            if (resolved) {
              arrChanged = true;
              return resolved;
            }
          }
          return entry;
        });
        if (arrChanged) {
          copy[f] = nextArr;
          changed = true;
        }
      } else if (typeof val === 'string' && val.startsWith(PG_MEDIA_PREFIX)) {
        const resolved = pgMediaCache.get(val);
        if (resolved) {
          copy[f] = resolved;
          changed = true;
        }
      }
    }
    return changed ? (copy as T) : item;
  });
}

async function amplifyRpc<T>(fnName: string, body: Record<string, unknown> = {}): Promise<T> {
  const origin = getApiOrigin();
  if (!origin) {
    throw new Error('Backend API URL is not configured (VITE_API_BASE_URL missing).');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (API_CONFIG.amplifyApiKey) {
    headers.apikey = API_CONFIG.amplifyApiKey;
  }

  let res: Response;
  try {
    res = await fetch(`${origin}/rest/rpc/${fnName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Unable to reach server (${origin}). Please check your internet connection. [${rawMsg}]`
    );
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const rawMsg = errBody.message || errBody.error || `RPC ${fnName} failed (${res.status})`;
    if (
      errBody.code === '28000' ||
      String(rawMsg).toLowerCase().includes('invalid or expired session')
    ) {
      setTokens(null);
    }
    const err = new Error(String(rawMsg).replace(/\s*\[ACCOUNT_DELETED\]/g, '').trim()) as Error & {
      code?: string;
    };
    if (String(rawMsg).includes('[ACCOUNT_DELETED]')) {
      err.code = 'ACCOUNT_DELETED';
    } else if (errBody.code) {
      err.code = String(errBody.code);
    }
    throw err;
  }

  return (await res.json()) as T;
}

function requireAccessToken(): string {
  const token = getTokens()?.accessToken;
  if (!token) {
    throw new Error('Authentication required');
  }
  return token;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  if (!isLiveApiEnabled()) {
    throw new Error('Live API base URL is not configured');
  }

  const base = API_CONFIG.baseUrl.trim().replace(/\/+$/, '');
  const tokens = getTokens();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (tokens?.accessToken) {
    headers.set('Authorization', `Bearer ${tokens.accessToken}`);
  }

  const res = await fetch(`${base}${path}`, { cache: 'no-store', ...options, headers });

  if (res.status === 401 && retryOn401 && tokens?.refreshToken) {
    const refreshRes = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (refreshRes.ok) {
      const refreshed = (await refreshRes.json()) as { accessToken: string };
      setTokens({
        accessToken: refreshed.accessToken,
        refreshToken: tokens.refreshToken,
        userType: tokens.userType,
      });
      return apiRequest<T>(path, options, false);
    } else {
      setTokens(null);
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const rawMsg = errBody.error || `API request failed (${res.status})`;
    const err = new Error(String(rawMsg).replace(/\s*\[ACCOUNT_DELETED\]/g, '').trim()) as Error & {
      code?: string;
    };
    if (errBody.code === 'ACCOUNT_DELETED' || String(rawMsg).includes('[ACCOUNT_DELETED]')) {
      err.code = 'ACCOUNT_DELETED';
    } else if (errBody.code) {
      err.code = String(errBody.code);
    }
    throw err;
  }

  return (await res.json()) as T;
}

export type CitizenOtpPurpose = 'citizen_register' | 'citizen_recover';

export function isAccountDeletedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  if (record.code === 'ACCOUNT_DELETED') return true;
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return msg.includes('account_deleted') || msg.includes('account was deleted');
}

async function otpLambdaRequest<T>(path: '/otp/send' | '/otp/verify', body: Record<string, unknown>): Promise<T> {
  const base = API_CONFIG.otpApiUrl;
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`Unable to reach OTP service (${base}). [${rawMsg}]`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.message || `OTP request failed (${res.status})`);
  }
  return data as T;
}

export const apiClient = {
  // Auth - Citizen
  sendCitizenOtp(mobile: string, purpose: CitizenOtpPurpose = 'citizen_register') {
    if (isAmplifyBackendMode()) {
      if (API_CONFIG.otpApiUrl) {
        return otpLambdaRequest<{
          ok: boolean;
          provider: string;
          expiresInSeconds: number;
          devOtp?: string;
        }>('/otp/send', { mobile, purpose });
      }
      return amplifyRpc<{
        ok: boolean;
        provider: string;
        expiresInSeconds: number;
        devOtp?: string;
      }>('rpc_citizen_otp_send', { p_mobile: mobile, p_purpose: purpose });
    }
    return apiRequest<{ ok: boolean; provider: string; expiresInSeconds: number; devOtp?: string }>(
      '/auth/citizen/otp/send',
      { method: 'POST', body: JSON.stringify({ mobile, purpose }) }
    );
  },

  async verifyCitizenOtp(payload: {
    mobile: string;
    otp: string;
    name?: string;
    wardId?: number;
    pin?: string;
    purpose?: CitizenOtpPurpose;
  }) {
    const purpose = payload.purpose ?? 'citizen_register';
    const data = isAmplifyBackendMode()
      ? API_CONFIG.otpApiUrl
        ? await otpLambdaRequest<{
            accessToken: string;
            refreshToken: string;
            recovered?: boolean;
            citizen: CitizenProfile & { id: string };
          }>('/otp/verify', { ...payload, purpose })
        : await amplifyRpc<{
            accessToken: string;
            refreshToken: string;
            recovered?: boolean;
            citizen: CitizenProfile & { id: string };
          }>('rpc_citizen_otp_verify', {
            p_mobile: payload.mobile,
            p_otp: payload.otp,
            p_name: payload.name ?? null,
            p_ward_id: payload.wardId ?? null,
            p_pin: payload.pin ?? null,
            p_purpose: purpose,
          })
      : await apiRequest<{
        accessToken: string;
        refreshToken: string;
        recovered?: boolean;
        citizen: CitizenProfile & { id: string };
      }>('/auth/citizen/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ ...payload, purpose }),
      });
    setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      userType: 'citizen',
    });
    return { ...data.citizen, recovered: Boolean(data.recovered) };
  },

  async loginCitizenWithPin(mobile: string, pin: string) {
    const data = isAmplifyBackendMode()
      ? await amplifyRpc<{
        accessToken: string;
        refreshToken: string;
        citizen: CitizenProfile & { id: string };
      }>('rpc_citizen_pin_login', {
        p_mobile: mobile,
        p_pin: pin,
      })
      : await apiRequest<{
        accessToken: string;
        refreshToken: string;
        citizen: CitizenProfile & { id: string };
      }>('/auth/citizen/login', {
        method: 'POST',
        body: JSON.stringify({ mobile, pin }),
      });
    setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      userType: 'citizen',
    });
    return data.citizen;
  },

  getMyCitizenProfile() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ citizen: CitizenProfile & { id: string } }>('rpc_citizen_me', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ citizen: CitizenProfile & { id: string } }>('/auth/citizen/me');
  },

  updateCitizenProfile(patch: { name?: string; wardId?: number }) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ citizen: CitizenProfile & { id: string } }>(
        'rpc_citizen_update_profile',
        {
          p_token: requireAccessToken(),
          p_name: patch.name ?? null,
          p_ward_id: patch.wardId ?? null,
        }
      );
    }
    return apiRequest<{ citizen: CitizenProfile & { id: string } }>('/auth/citizen/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteMyCitizenAccount() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_citizen_delete_me', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ ok: boolean }>('/auth/citizen/me', { method: 'DELETE' });
  },

  // Auth - Officer
  getMyOfficerProfile() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ employee: Employee }>('rpc_officer_me', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ employee: Employee }>('/auth/officer/me');
  },

  async loginOfficer(identifier: string, password: string) {
    const data = isAmplifyBackendMode()
      ? await amplifyRpc<{
        accessToken: string;
        refreshToken: string;
        employee: Employee;
      }>('rpc_officer_login', {
        p_identifier: identifier,
        p_password: password,
      })
      : await apiRequest<{
        accessToken: string;
        refreshToken: string;
        employee: Employee;
      }>('/auth/officer/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
    setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      userType: 'employee',
    });
    return data.employee;
  },

  logout() {
    const tok = getTokens()?.accessToken;
    setTokens(null);
    if (isAmplifyBackendMode() && tok) {
      void amplifyRpc('rpc_logout', { p_token: tok }).catch(() => { });
    }
  },

  // PostgreSQL Media Storage (uploads binary directly to media_files BYTEA)
  async uploadDataUrlToPostgres(
    dataUrl: string,
    folder: 'complaints' | 'works' | 'news' | 'general' = 'complaints',
    fileName?: string
  ): Promise<string> {
    if (!dataUrl) return dataUrl;
    const existingRef = dataUrlToPgMedia.get(dataUrl);
    if (existingRef) return existingRef;
    if (!dataUrl.startsWith('data:')) {
      return dataUrl;
    }

    const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
    const mimeType =
      mimeMatch &&
        (mimeMatch[1] === 'image/webp' ||
          mimeMatch[1] === 'image/png' ||
          mimeMatch[1] === 'application/pdf')
        ? mimeMatch[1]
        : 'image/jpeg';

    if (isAmplifyBackendMode()) {
      const res = await amplifyRpc<{ id: string; url: string; sizeBytes: number }>(
        'rpc_upload_media',
        {
          p_token: requireAccessToken(),
          p_folder: folder,
          p_mime_type: mimeType,
          p_file_name: fileName || 'upload.jpg',
          p_data_base64: dataUrl,
        }
      );
      pgMediaCache.set(res.url, dataUrl);
      dataUrlToPgMedia.set(dataUrl, res.url);
      return res.url;
    }

    const res = await apiRequest<{ id: string; url: string; sizeBytes: number }>('/media/upload', {
      method: 'POST',
      body: JSON.stringify({
        folder,
        mimeType,
        fileName,
        dataBase64: dataUrl,
      }),
    });

    const origin = getApiOrigin();
    return res.url.startsWith('http') ? res.url : `${origin}${res.url}`;
  },

  // Public bootstrap & feeds
  getPublicBootstrap() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{
        wards: unknown[];
        categories: unknown[];
        notices: Notice[];
        templeFeed: TempleLiveFeed | null;
      }>('rpc_public_bootstrap');
    }
    return apiRequest<{
      wards: unknown[];
      categories: unknown[];
      notices: Notice[];
      templeFeed: TempleLiveFeed | null;
    }>('/public/bootstrap');
  },

  async getMunicipalWorks() {
    const res = isAmplifyBackendMode()
      ? await amplifyRpc<{ works: AchievementItem[] }>('rpc_public_works')
      : await apiRequest<{ works: AchievementItem[] }>('/public/works');
    const works = await hydratePgMedia(
      res.works as unknown as Record<string, unknown>[],
      ['photo', 'photoBefore', 'photoAfter', 'photos']
    );
    return { works: works as unknown as AchievementItem[] };
  },

  async getCityNews() {
    const res = isAmplifyBackendMode()
      ? await amplifyRpc<{ news: NewsItem[] }>('rpc_public_news')
      : await apiRequest<{ news: NewsItem[] }>('/public/news');
    const news = await hydratePgMedia(
      res.news as unknown as Record<string, unknown>[],
      ['photo', 'photos']
    );
    return { news: news as unknown as NewsItem[] };
  },

  // Citizen Complaints, Bookings & Notifications
  async getMyComplaints() {
    const res = isAmplifyBackendMode()
      ? await amplifyRpc<{ complaints: Complaint[] }>('rpc_citizen_get_complaints', {
        p_token: requireAccessToken(),
      })
      : await apiRequest<{ complaints: Complaint[] }>('/citizen/complaints');
    const complaints = await hydratePgMedia(
      res.complaints as unknown as Record<string, unknown>[],
      ['beforePhoto', 'afterPhoto']
    );
    return { complaints: complaints as unknown as Complaint[] };
  },

  async createComplaint(payload: {
    category: string;
    ward: number;
    landmark: string;
    lat: number;
    lng: number;
    description?: string;
    beforePhoto?: string;
  }) {
    if (isAmplifyBackendMode()) {
      const res = await amplifyRpc<{ complaint: Complaint }>('rpc_citizen_create_complaint', {
        p_token: requireAccessToken(),
        p_category: payload.category,
        p_ward: payload.ward,
        p_landmark: payload.landmark,
        p_lat: payload.lat,
        p_lng: payload.lng,
        p_description: payload.description ?? null,
        p_before_photo: normalizePgMediaRef(payload.beforePhoto) ?? null,
      });
      const hydrated = await hydratePgMedia(
        [res.complaint as unknown as Record<string, unknown>],
        ['beforePhoto', 'afterPhoto']
      );
      return { complaint: hydrated[0] as unknown as Complaint };
    }
    return apiRequest<{ complaint: Complaint }>('/citizen/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  rateComplaint(id: string, rating: number, comment?: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_citizen_rate_complaint', {
        p_token: requireAccessToken(),
        p_complaint_id: id,
        p_rating: rating,
        p_comment: comment ?? null,
      });
    }
    return apiRequest<{ ok: boolean }>(`/citizen/complaints/${id}/rate`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    });
  },

  reopenComplaint(id: string, reason: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_citizen_reopen_complaint', {
        p_token: requireAccessToken(),
        p_complaint_id: id,
        p_reason: reason,
      });
    }
    return apiRequest<{ ok: boolean }>(`/citizen/complaints/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  getMyTankerBookings() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ bookings: WaterTankerBooking[] }>('rpc_citizen_get_tanker_bookings', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ bookings: WaterTankerBooking[] }>('/citizen/bookings/tanker');
  },

  createTankerBooking(payload: Record<string, unknown>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ booking: WaterTankerBooking }>('rpc_citizen_create_tanker_booking', {
        p_token: requireAccessToken(),
        p_ward: payload.ward,
        p_address: payload.address,
        p_lat: payload.lat,
        p_lng: payload.lng,
        p_capacity_liters: payload.capacityLiters,
        p_purpose: payload.purpose,
        p_preferred_date: payload.preferredDate,
        p_preferred_slot: payload.preferredSlot,
        p_notes: payload.notes ?? null,
      });
    }
    return apiRequest<{ booking: WaterTankerBooking }>('/citizen/bookings/tanker', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMyJcbBookings() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ bookings: JcbBooking[] }>('rpc_citizen_get_jcb_bookings', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ bookings: JcbBooking[] }>('/citizen/bookings/jcb');
  },

  createJcbBooking(payload: Record<string, unknown>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ booking: JcbBooking }>('rpc_citizen_create_jcb_booking', {
        p_token: requireAccessToken(),
        p_ward: payload.ward,
        p_address: payload.address,
        p_lat: payload.lat,
        p_lng: payload.lng,
        p_work_type: payload.workType,
        p_duration_hours: payload.durationHours,
        p_preferred_date: payload.preferredDate,
        p_description: payload.description ?? null,
        p_notes: payload.notes ?? null,
      });
    }
    return apiRequest<{ booking: JcbBooking }>('/citizen/bookings/jcb', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getMyNotifications() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ notifications: AppNotification[] }>('rpc_citizen_get_notifications', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ notifications: AppNotification[] }>('/citizen/notifications');
  },

  markAllNotificationsRead() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_citizen_mark_notifications_read', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ ok: boolean }>('/citizen/notifications/read-all', { method: 'POST' });
  },

  markCitizenNotificationRead(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_citizen_mark_notification_read', {
        p_token: requireAccessToken(),
        p_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/citizen/notifications/${id}/read`, { method: 'POST' });
  },

  getOfficerNotifications() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ notifications: AppNotification[] }>('rpc_officer_get_notifications', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ notifications: AppNotification[] }>('/officer/notifications');
  },

  markAllOfficerNotificationsRead() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_officer_mark_notifications_read', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ ok: boolean }>('/officer/notifications/read-all', { method: 'POST' });
  },

  markOfficerNotificationRead(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_officer_mark_notification_read', {
        p_token: requireAccessToken(),
        p_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/notifications/${id}/read`, { method: 'POST' });
  },

  // Officer & Admin Endpoints
  async getScopedOfficerComplaints() {
    const res = isAmplifyBackendMode()
      ? await amplifyRpc<{ complaints: Complaint[] }>('rpc_officer_get_complaints', {
        p_token: requireAccessToken(),
      })
      : await apiRequest<{ complaints: Complaint[] }>('/officer/complaints');
    const complaints = await hydratePgMedia(
      res.complaints as unknown as Record<string, unknown>[],
      ['beforePhoto', 'afterPhoto']
    );
    return { complaints: complaints as unknown as Complaint[] };
  },

  assignComplaint(id: string, staffId: string, note?: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_officer_assign_complaint', {
        p_token: requireAccessToken(),
        p_complaint_id: id,
        p_staff_id: staffId,
        p_note: note ?? null,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ staffId, note }),
    });
  },

  addOfficerDirective(id: string, note: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_officer_add_directive', {
        p_token: requireAccessToken(),
        p_complaint_id: id,
        p_note: note,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/directive`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  startComplaintWork(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_officer_start_work', {
        p_token: requireAccessToken(),
        p_complaint_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/start`, {
      method: 'POST',
    });
  },

  resolveComplaint(id: string, afterPhoto: string, remark: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_officer_resolve_complaint', {
        p_token: requireAccessToken(),
        p_complaint_id: id,
        p_after_photo: normalizePgMediaRef(afterPhoto) || afterPhoto,
        p_remark: remark,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ afterPhoto, remark }),
    });
  },

  getAdminEmployees() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ employees: Employee[] }>('rpc_admin_get_employees', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ employees: Employee[] }>('/officer/admin/employees');
  },

  addEmployee(payload: Omit<Employee, 'id' | 'active'> & { password?: string }) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ employee: Employee }>('rpc_admin_add_employee', {
        p_token: requireAccessToken(),
        p_emp_code: payload.empCode,
        p_name_hi: payload.nameHi,
        p_name_en: payload.nameEn,
        p_mobile: payload.mobile,
        p_role: payload.role,
        p_department: payload.department,
        p_password: payload.password || payload.pin || '1234',
      });
    }
    return apiRequest<{ employee: Employee }>('/officer/admin/employees', {
      method: 'POST',
      body: JSON.stringify({ ...payload, password: payload.password || payload.pin }),
    });
  },

  updateEmployee(id: string, patch: Partial<Employee> & { password?: string }) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ employee: Employee | null }>('rpc_admin_update_employee', {
        p_token: requireAccessToken(),
        p_id: id,
        p_name_hi: patch.nameHi ?? null,
        p_name_en: patch.nameEn ?? null,
        p_mobile: patch.mobile ?? null,
        p_role: patch.role ?? null,
        p_department: patch.department ?? null,
        p_active: typeof patch.active === 'boolean' ? patch.active : null,
        p_password: patch.password || patch.pin || null,
      });
    }
    return apiRequest<{ employee: Employee | null }>(`/officer/admin/employees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteEmployee(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_delete_employee', {
        p_token: requireAccessToken(),
        p_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/employees/${id}`, { method: 'DELETE' });
  },

  addWork(item: Omit<AchievementItem, 'id'>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ id: string }>('rpc_admin_add_work', {
        p_token: requireAccessToken(),
        p_work: {
          ...item,
          photo: normalizePgMediaRef(item.photo),
          photoBefore: normalizePgMediaRef(item.photoBefore),
          photoAfter: normalizePgMediaRef(item.photoAfter),
          photos: item.photos?.map((p) => normalizePgMediaRef(p) || p),
        },
      });
    }
    return apiRequest<{ id: string }>('/officer/admin/works', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },

  updateWork(id: string, patch: Partial<AchievementItem>) {
    const hasKeyMetric = Object.prototype.hasOwnProperty.call(patch, 'keyMetric');
    const payload = {
      ...patch,
      ...(hasKeyMetric ? { keyMetric: patch.keyMetric ?? null } : {}),
      ...('ward' in patch ? { ward: patch.ward ?? null } : {}),
      ...('photo' in patch ? { photo: normalizePgMediaRef(patch.photo) ?? null } : {}),
      ...('photoBefore' in patch
        ? { photoBefore: normalizePgMediaRef(patch.photoBefore) ?? null }
        : {}),
      ...('photoAfter' in patch
        ? { photoAfter: normalizePgMediaRef(patch.photoAfter) ?? null }
        : {}),
    };
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_update_work', {
        p_token: requireAccessToken(),
        p_id: id,
        p_patch: {
          ...payload,
          ...(patch.photos !== undefined
            ? { photos: patch.photos.map((p) => normalizePgMediaRef(p) || p) }
            : {}),
        },
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/works/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteWork(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_delete_work', {
        p_token: requireAccessToken(),
        p_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/works/${id}`, { method: 'DELETE' });
  },

  addNews(item: Omit<NewsItem, 'id'>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ id: string }>('rpc_admin_add_news', {
        p_token: requireAccessToken(),
        p_news: {
          ...item,
          photo: normalizePgMediaRef(item.photo),
          photos: item.photos?.map((p) => normalizePgMediaRef(p) || p),
        },
      });
    }
    return apiRequest<{ id: string }>('/officer/admin/news', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },

  updateNews(id: string, patch: Partial<NewsItem>) {
    const payload = {
      ...patch,
      ...('photo' in patch ? { photo: normalizePgMediaRef(patch.photo) ?? null } : {}),
    };
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_update_news', {
        p_token: requireAccessToken(),
        p_id: id,
        p_patch: {
          ...payload,
          ...(patch.photos !== undefined
            ? { photos: patch.photos.map((p) => normalizePgMediaRef(p) || p) }
            : {}),
        },
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/news/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteNews(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_delete_news', {
        p_token: requireAccessToken(),
        p_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/news/${id}`, { method: 'DELETE' });
  },

  addNotice(item: Omit<Notice, 'id'>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ id: string }>('rpc_admin_add_notice', {
        p_token: requireAccessToken(),
        p_notice: item,
      });
    }
    return apiRequest<{ id: string }>('/officer/admin/notices', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },

  updateNotice(id: string, patch: Partial<Notice>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_update_notice', {
        p_token: requireAccessToken(),
        p_id: id,
        p_patch: patch,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/notices/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteNotice(id: string) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_delete_notice', {
        p_token: requireAccessToken(),
        p_id: id,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/notices/${id}`, { method: 'DELETE' });
  },

  updateTempleFeed(patch: Partial<TempleLiveFeed>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_update_temple_feed', {
        p_token: requireAccessToken(),
        p_patch: patch,
      });
    }
    return apiRequest<{ ok: boolean }>('/officer/admin/temple-feed', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  getAdminTankerBookings() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ bookings: WaterTankerBooking[] }>('rpc_admin_get_tanker_bookings', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ bookings: WaterTankerBooking[] }>('/officer/admin/bookings/tanker');
  },

  updateTankerBooking(id: string, patch: Partial<WaterTankerBooking>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_update_tanker_booking', {
        p_token: requireAccessToken(),
        p_id: id,
        p_patch: patch,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/bookings/tanker/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  getAdminJcbBookings() {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ bookings: JcbBooking[] }>('rpc_admin_get_jcb_bookings', {
        p_token: requireAccessToken(),
      });
    }
    return apiRequest<{ bookings: JcbBooking[] }>('/officer/admin/bookings/jcb');
  },

  updateJcbBooking(id: string, patch: Partial<JcbBooking>) {
    if (isAmplifyBackendMode()) {
      return amplifyRpc<{ ok: boolean }>('rpc_admin_update_jcb_booking', {
        p_token: requireAccessToken(),
        p_id: id,
        p_patch: patch,
      });
    }
    return apiRequest<{ ok: boolean }>(`/officer/admin/bookings/jcb/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
};
