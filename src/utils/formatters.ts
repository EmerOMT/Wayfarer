import { UnitSystem } from '../types/trip';

export interface DayColorToken {
  hex: string;
  borderHex: string;
  textClass: string;
  softBgClass: string;
}

const DAY_PALETTE: DayColorToken[] = [
  {
    hex: '#0F766E', // Forest Teal
    borderHex: '#115E59',
    textClass: 'text-teal-800',
    softBgClass: 'bg-teal-50/70',
  },
  {
    hex: '#1D4ED8', // Atlas Cobalt
    borderHex: '#1E40AF',
    textClass: 'text-blue-800',
    softBgClass: 'bg-blue-50/70',
  },
  {
    hex: '#B45309', // Canyon Ochre
    borderHex: '#92400E',
    textClass: 'text-amber-800',
    softBgClass: 'bg-amber-50/70',
  },
  {
    hex: '#6D28D9', // Highland Plum
    borderHex: '#5B21B6',
    textClass: 'text-violet-800',
    softBgClass: 'bg-violet-50/70',
  },
  {
    hex: '#BE123C', // Redwood Crimson
    borderHex: '#9F1239',
    textClass: 'text-rose-800',
    softBgClass: 'bg-rose-50/70',
  },
  {
    hex: '#334155', // Granite Slate
    borderHex: '#1E293B',
    textClass: 'text-slate-700',
    softBgClass: 'bg-slate-100/80',
  },
];

export function getDayColor(day: number): DayColorToken {
  const index = Math.max(0, day - 1) % DAY_PALETTE.length;
  return DAY_PALETTE[index];
}

export function formatDistance(
  meters: number,
  unitSystem: UnitSystem = 'imperial'
): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return unitSystem === 'imperial' ? '0 mi' : '0 km';
  }
  if (unitSystem === 'metric') {
    const km = meters / 1000;
    return km >= 100 ? `${Math.round(km).toLocaleString()} km` : `${km.toFixed(1)} km`;
  }
  const miles = meters / 1609.344;
  return miles >= 100
    ? `${Math.round(miles).toLocaleString()} mi`
    : `${miles.toFixed(1)} mi`;
}

export function formatDuration(millis: number): string {
  if (!Number.isFinite(millis) || millis <= 0) {
    return '0m';
  }
  const totalMinutes = Math.round(millis / 60000);
  if (totalMinutes < 1) return '<1m';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatStayMinutes(minutes: number): string {
  if (!minutes || minutes <= 0) return 'Quick stop';
  if (minutes >= 720) return 'Overnight';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m stay`;
  if (mins === 0) return `${hrs}h stay`;
  return `${hrs}h ${mins}m stay`;
}

export function formatDateForDay(startDate: string, dayNumber: number): string | null {
  if (!startDate) return null;
  const parts = startDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  date.setDate(date.getDate() + (dayNumber - 1));
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Tier 2 Google Maps Platform quota error detector.
 * Only dispatches `gmp-quota-exceeded` for genuine quota/billing exhaustion errors,
 * never for empty search results or generic network timeouts.
 */
export function notifyIfQuotaError(err: unknown): boolean {
  if (!err) return false;
  const errObj = err as {
    status?: string | number;
    code?: string | number;
    message?: string;
    name?: string;
  };
  const combined = `${errObj.status ?? ''} ${errObj.code ?? ''} ${errObj.name ?? ''} ${errObj.message ?? String(err)}`.toUpperCase();

  const isQuota =
    errObj.status === 429 ||
    errObj.code === 429 ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.includes('OVER_QUERY_LIMIT') ||
    combined.includes('OVERQUOTAMAPERROR') ||
    combined.includes('QUOTAEXCEEDEDERROR') ||
    combined.includes('QUOTA_EXCEEDED');

  if (isQuota) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
