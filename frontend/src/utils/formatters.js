import { DAYS_OF_WEEK } from './constants.js';

const ASSET_BASE_URL = import.meta.env.VITE_ASSET_BASE_URL || '';

export function resolveAssetUrl(path) {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${ASSET_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function formatDateReadable(yyyyMmDd) {
  if (!yyyyMmDd) return '';
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTimeReadable(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatOperatingDays(days = []) {
  const sorted = [...days].sort((a, b) => a - b);
  return sorted
    .map((d) => DAYS_OF_WEEK.find((day) => day.value === d)?.short)
    .filter(Boolean)
    .join(', ');
}

export function getTodayInputDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getErrorMessage(err, fallback = 'Something went wrong') {
  if (!err) return fallback;
  if (Array.isArray(err.details) && err.details.length > 0) {
    return err.details.map((d) => d.message).join(' • ');
  }
  return err.message || fallback;
}
