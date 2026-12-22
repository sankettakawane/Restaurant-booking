import { BOOKING_STATUS, TABLE_TYPE_LABELS } from '../../utils/constants.js';

const STATUS_STYLES = {
  [BOOKING_STATUS.PENDING]: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  [BOOKING_STATUS.CONFIRMED]: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  [BOOKING_STATUS.CANCELLED]: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  [BOOKING_STATUS.COMPLETED]: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  [BOOKING_STATUS.NO_SHOW]: 'bg-slate-100 text-slate-700 ring-slate-500/20',
};

export function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-500/20';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${style}`}
    >
      {status?.replace('_', ' ')}
    </span>
  );
}

export function ActiveBadge({ isActive, activeLabel = 'Active', inactiveLabel = 'Inactive' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
        isActive
          ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
          : 'bg-slate-100 text-slate-600 ring-slate-500/20'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {isActive ? activeLabel : inactiveLabel}
    </span>
  );
}

export function TableTypeBadge({ tableType }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {TABLE_TYPE_LABELS[tableType] || tableType}
    </span>
  );
}
