import { API_CONFIG } from '../config/appFlavor';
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
    // Ignore storage quota errors
  }
}

export function isLiveApiEnabled(): boolean {
  return Boolean(API_CONFIG.baseUrl && API_CONFIG.baseUrl.trim().length > 0);
}

function getApiOrigin(): string {
  const base = API_CONFIG.baseUrl.replace(/\/$/, '');
  return base.replace(/\/v1$/i, '');
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  if (!isLiveApiEnabled()) {
    throw new Error('Live API base URL is not configured');
  }

  const base = API_CONFIG.baseUrl.replace(/\/$/, '');
  const tokens = getTokens();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (tokens?.accessToken) {
    headers.set('Authorization', `Bearer ${tokens.accessToken}`);
  }

  const res = await fetch(`${base}${path}`, { ...options, headers });

  if (res.status === 401 && retryOn401 && tokens?.refreshToken) {
    const refreshRes = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (refreshRes.ok) {
      const refreshed = (await refreshRes.json()) as { accessToken: string };
      setTokens({ accessToken: refreshed.accessToken, refreshToken: tokens.refreshToken });
      return apiRequest<T>(path, options, false);
    } else {
      setTokens(null);
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `API request failed (${res.status})`);
  }

  return (await res.json()) as T;
}

export const apiClient = {
  // Auth - Citizen
  sendCitizenOtp(mobile: string, purpose: 'citizen_login' | 'citizen_register') {
    return apiRequest<{ ok: boolean; provider: string; expiresInSeconds: number; devOtp?: string }>(
      '/auth/citizen/otp/send',
      { method: 'POST', body: JSON.stringify({ mobile, purpose }) }
    );
  },

  async verifyCitizenOtp(payload: { mobile: string; otp: string; name?: string; wardId?: number }) {
    const data = await apiRequest<{
      accessToken: string;
      refreshToken: string;
      citizen: CitizenProfile & { id: string };
    }>('/auth/citizen/otp/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data.citizen;
  },

  getMyCitizenProfile() {
    return apiRequest<{ citizen: CitizenProfile & { id: string } }>('/auth/citizen/me');
  },

  updateCitizenProfile(patch: { name?: string; wardId?: number }) {
    return apiRequest<{ citizen: CitizenProfile & { id: string } }>('/auth/citizen/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteMyCitizenAccount() {
    return apiRequest<{ ok: boolean }>('/auth/citizen/me', { method: 'DELETE' });
  },

  // Auth - Officer
  async loginOfficer(identifier: string, password: string) {
    const data = await apiRequest<{
      accessToken: string;
      refreshToken: string;
      employee: Employee;
    }>('/auth/officer/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    return data.employee;
  },

  logout() {
    setTokens(null);
  },

  // PostgreSQL Media Storage (uploads binary directly to media_files BYTEA)
  async uploadDataUrlToPostgres(
    dataUrl: string,
    folder: 'complaints' | 'works' | 'news' | 'general' = 'complaints',
    fileName?: string
  ): Promise<string> {
    if (!dataUrl || !dataUrl.startsWith('data:')) {
      return dataUrl;
    }
    const mimeMatch = dataUrl.match(/^data:([^;]+);base64,/);
    const mimeType =
      mimeMatch && (mimeMatch[1] === 'image/webp' || mimeMatch[1] === 'image/png' || mimeMatch[1] === 'application/pdf')
        ? mimeMatch[1]
        : 'image/jpeg';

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
    return apiRequest<{
      wards: unknown[];
      categories: unknown[];
      notices: Notice[];
      templeFeed: TempleLiveFeed | null;
    }>('/public/bootstrap');
  },
  getMunicipalWorks() {
    return apiRequest<{ works: AchievementItem[] }>('/public/works');
  },
  getCityNews() {
    return apiRequest<{ news: NewsItem[] }>('/public/news');
  },

  // Citizen Complaints, Bookings & Notifications
  getMyComplaints() {
    return apiRequest<{ complaints: Complaint[] }>('/citizen/complaints');
  },
  createComplaint(payload: {
    category: string;
    ward: number;
    landmark: string;
    lat: number;
    lng: number;
    description?: string;
    beforePhoto?: string;
  }) {
    return apiRequest<{ complaint: Complaint }>('/citizen/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  rateComplaint(id: string, rating: number, comment?: string) {
    return apiRequest<{ ok: boolean }>(`/citizen/complaints/${id}/rate`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment }),
    });
  },
  reopenComplaint(id: string, reason: string) {
    return apiRequest<{ ok: boolean }>(`/citizen/complaints/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  getMyTankerBookings() {
    return apiRequest<{ bookings: WaterTankerBooking[] }>('/citizen/bookings/tanker');
  },
  createTankerBooking(payload: Record<string, unknown>) {
    return apiRequest<{ booking: WaterTankerBooking }>('/citizen/bookings/tanker', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMyJcbBookings() {
    return apiRequest<{ bookings: JcbBooking[] }>('/citizen/bookings/jcb');
  },
  createJcbBooking(payload: Record<string, unknown>) {
    return apiRequest<{ booking: JcbBooking }>('/citizen/bookings/jcb', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMyNotifications() {
    return apiRequest<{ notifications: AppNotification[] }>('/citizen/notifications');
  },
  markAllNotificationsRead() {
    return apiRequest<{ ok: boolean }>('/citizen/notifications/read-all', { method: 'POST' });
  },

  // Officer & Admin Endpoints
  getScopedOfficerComplaints() {
    return apiRequest<{ complaints: Complaint[] }>('/officer/complaints');
  },
  assignComplaint(id: string, staffId: string, note?: string) {
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ staffId, note }),
    });
  },
  addOfficerDirective(id: string, note: string) {
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/directive`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },
  startComplaintWork(id: string) {
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/start`, {
      method: 'POST',
    });
  },
  resolveComplaint(id: string, afterPhoto: string, remark: string) {
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ afterPhoto, remark }),
    });
  },
  getAdminEmployees() {
    return apiRequest<{ employees: Employee[] }>('/officer/admin/employees');
  },
  addEmployee(payload: Omit<Employee, 'id' | 'active'> & { password?: string }) {
    return apiRequest<{ employee: Employee }>('/officer/admin/employees', {
      method: 'POST',
      body: JSON.stringify({ ...payload, password: payload.password || payload.pin }),
    });
  },
  updateEmployee(id: string, patch: Partial<Employee>) {
    return apiRequest<{ employee: Employee | null }>(`/officer/admin/employees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  deleteEmployee(id: string) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/employees/${id}`, { method: 'DELETE' });
  },
  addWork(item: Omit<AchievementItem, 'id'>) {
    return apiRequest<{ id: string }>('/officer/admin/works', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },
  updateWork(id: string, patch: Partial<AchievementItem>) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/works/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  deleteWork(id: string) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/works/${id}`, { method: 'DELETE' });
  },
  addNews(item: Omit<NewsItem, 'id'>) {
    return apiRequest<{ id: string }>('/officer/admin/news', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },
  updateNews(id: string, patch: Partial<NewsItem>) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/news/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  deleteNews(id: string) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/news/${id}`, { method: 'DELETE' });
  },
  addNotice(item: Omit<Notice, 'id'>) {
    return apiRequest<{ id: string }>('/officer/admin/notices', {
      method: 'POST',
      body: JSON.stringify(item),
    });
  },
  updateNotice(id: string, patch: Partial<Notice>) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/notices/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  deleteNotice(id: string) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/notices/${id}`, { method: 'DELETE' });
  },
  updateTempleFeed(patch: Partial<TempleLiveFeed>) {
    return apiRequest<{ ok: boolean }>('/officer/admin/temple-feed', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  getAdminTankerBookings() {
    return apiRequest<{ bookings: WaterTankerBooking[] }>('/officer/admin/bookings/tanker');
  },
  updateTankerBooking(id: string, patch: Partial<WaterTankerBooking>) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/bookings/tanker/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
  getAdminJcbBookings() {
    return apiRequest<{ bookings: JcbBooking[] }>('/officer/admin/bookings/jcb');
  },
  updateJcbBooking(id: string, patch: Partial<JcbBooking>) {
    return apiRequest<{ ok: boolean }>(`/officer/admin/bookings/jcb/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },
};
