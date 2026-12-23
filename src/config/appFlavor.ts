import { AppMode } from '../types';

export type AppFlavor = 'citizen' | 'officer' | 'all';

const rawFlavor = (import.meta.env.VITE_APP_FLAVOR as string | undefined)?.toLowerCase();

export const APP_FLAVOR: AppFlavor =
  rawFlavor === 'citizen' || rawFlavor === 'officer' ? rawFlavor : 'all';

export const CAN_SWITCH_PORTAL = APP_FLAVOR === 'all';

export const BYPASS_OTP =
  ((import.meta.env.VITE_BYPASS_OTP as string | undefined) || '').toLowerCase() === 'true';

export const BYPASS_OTP_CODE =
  (import.meta.env.VITE_BYPASS_OTP_CODE as string | undefined)?.trim() || '123456';

export const API_CONFIG = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) || '',
  amplifyApiKey: (import.meta.env.VITE_AMPLIFY_API_KEY as string | undefined)?.trim() || '',
  otpApiUrl:
    (import.meta.env.VITE_OTP_API_URL as string | undefined)?.trim().replace(/\/+$/, '') || '',
  mapTileUrl:
    (import.meta.env.VITE_OSM_TILE_URL as string | undefined) ||
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  nominatimUrl:
    (import.meta.env.VITE_NOMINATIM_URL as string | undefined) ||
    'https://nominatim.openstreetmap.org',
};

export function isAmplifyBackendMode(): boolean {
  const url = API_CONFIG.baseUrl.trim().toLowerCase();
  return Boolean(API_CONFIG.amplifyApiKey || url.includes('.backend.amplify.app'));
}

export function resolveInitialAppMode(persistedMode?: AppMode): AppMode {
  if (APP_FLAVOR === 'citizen') return 'citizen';
  if (APP_FLAVOR === 'officer') return 'officer';

  if (typeof window !== 'undefined') {
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const portalParam = params.get('portal')?.toLowerCase();

    if (portalParam === 'officer' || path.endsWith('/officer') || path.includes('/officer/')) {
      return 'officer';
    }
    if (portalParam === 'citizen') {
      return 'citizen';
    }
  }

  return persistedMode || 'citizen';
}
