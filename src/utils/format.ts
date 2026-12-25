import { Language } from '../types';

export function formatDateTime(iso: string, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDate(iso: string, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatLocalDateInput(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatClockTimeLabels(input: Date | string = new Date()): {
  timeHi: string;
  timeEn: string;
} {
  const d = typeof input === 'string' ? new Date(input) : input;
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const hours24 = safeDate.getHours();
  const minutes = String(safeDate.getMinutes()).padStart(2, '0');
  const isPm = hours24 >= 12;
  const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
  return {
    timeHi: `${hours12}:${minutes} ${isPm ? 'अपराह्न' : 'पूर्वाह्न'}`,
    timeEn: `${hours12}:${minutes} ${isPm ? 'PM' : 'AM'}`,
  };
}

export function getNewsDisplayTime(
  item: { timeHi: string; timeEn: string; createdAt?: string; updatedAt?: string },
  lang: Language
): string {
  const timestamp = item.updatedAt || item.createdAt;
  if (timestamp) {
    const parsed = new Date(timestamp);
    if (!Number.isNaN(parsed.getTime())) {
      const labels = formatClockTimeLabels(parsed);
      return lang === 'hi' ? labels.timeHi : labels.timeEn;
    }
  }
  return lang === 'hi' ? item.timeHi : item.timeEn;
}

export function formatDurationMs(ms: number, lang: Language): string {
  const absMs = Math.abs(ms);
  const totalMinutes = Math.max(1, Math.round(absMs / (60 * 1000)));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (lang === 'hi') {
    if (days > 0) return `${days} दिन ${hours} घंटे`;
    if (hours > 0) return `${hours} घंटे ${mins} मिनट`;
    return `${mins} मिनट`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// REAL INTEGRATION NOTE: External Google Maps / MapMyIndia deep link for turn-by-turn directions
export function getMapsDirectionsUrl(lat: number, lng: number, label?: string): string {
  const dest = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const query = label ? `&destination_place_id=${encodeURIComponent(label)}` : '';
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}${query ? '' : ''}`;
}

export function getMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function matchesSearchQuery(
  query: string,
  searchableValues: Array<string | number | undefined | null>
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const searchableText = searchableValues
    .filter((value): value is string | number => value !== undefined && value !== null)
    .map((value) => normalizeSearchText(String(value)))
    .filter(Boolean)
    .join(' ');

  return normalizedQuery
    .split(' ')
    .every((term) => searchableText.includes(term));
}

export function isNotificationForCitizen(
  notification: { targetEmployeeId?: string; targetMobile?: string; complaintId?: string },
  citizenMobile: string,
  myComplaintIds: Set<string>
): boolean {
  if (notification.targetEmployeeId) return false;
  if (notification.targetMobile) return notification.targetMobile === citizenMobile;
  if (notification.complaintId) return myComplaintIds.has(notification.complaintId);
  return true;
}

export function isNotificationForEmployee(
  notification: { targetEmployeeId?: string },
  employeeId?: string | null
): boolean {
  if (!employeeId) return false;
  return notification.targetEmployeeId === employeeId;
}

// Resize uploaded image to max 800px wide JPEG data URL so it fits cleanly inside localStorage
export function resizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const maxDim = 760;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
