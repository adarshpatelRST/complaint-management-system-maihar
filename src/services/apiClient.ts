import { API_CONFIG } from '../config/appFlavor';
import {
  AchievementItem,
  CitizenProfile,
  Complaint,
  Employee,
  JcbBooking,
  NewsItem,
  WaterTankerBooking,
} from '../types';

const TOKEN_STORAGE_KEY = 'maihar_auth_tokens_v1';

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

function getTokens(): AuthTokens | null {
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

  // S3 Presigned Upload
  async uploadPhotoBlob(blob: Blob, folder: 'complaints' | 'works' | 'news' = 'complaints') {
    const contentType = blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const presign = await apiRequest<{
      mode: 's3' | 'mock';
      uploadUrl: string | null;
      publicUrl: string;
    }>('/citizen/uploads/presign', {
      method: 'POST',
      body: JSON.stringify({ folder, contentType }),
    });

    if (presign.mode === 's3' && presign.uploadUrl) {
      const uploadRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: blob,
      });
      if (!uploadRes.ok) {
        throw new Error('Failed to upload image to S3');
      }
    }
    return presign.publicUrl;
  },

  // Public bootstrap & feeds
  getPublicBootstrap() {
    return apiRequest<{ wards: unknown[]; categories: unknown[]; notices: unknown[]; templeFeed: unknown }>(
      '/public/bootstrap'
    );
  },
  getMunicipalWorks() {
    return apiRequest<{ works: AchievementItem[] }>('/public/works');
  },
  getCityNews() {
    return apiRequest<{ news: NewsItem[] }>('/public/news');
  },

  // Citizen Complaints & Bookings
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
    return apiRequest<{ booking: { id: string } }>('/citizen/bookings/tanker', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getMyJcbBookings() {
    return apiRequest<{ bookings: JcbBooking[] }>('/citizen/bookings/jcb');
  },
  createJcbBooking(payload: Record<string, unknown>) {
    return apiRequest<{ booking: { id: string } }>('/citizen/bookings/jcb', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Officer Endpoints
  getScopedOfficerComplaints() {
    return apiRequest<{ complaints: Complaint[] }>('/officer/complaints');
  },
  assignComplaint(id: string, staffId: string, note?: string) {
    return apiRequest<{ ok: boolean }>(`/officer/complaints/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ staffId, note }),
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
};
