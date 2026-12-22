import { ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function BookingCalendar({
  month,
  onMonthChange,
  daysData = [],
  selectedDate = '',
  onSelectDate,
}) {
  const [yearNum, monthNum] = month.split('-').map(Number);
  const firstDay = new Date(Date.UTC(yearNum, monthNum - 1, 1));
  const startWeekday = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();

  const dataMap = new Map(daysData.map((d) => [d.date, d]));

  const shiftMonth = (delta) => {
    const d = new Date(Date.UTC(yearNum, monthNum - 1 + delta, 1));
    const nextMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    onMonthChange(nextMonth);
  };

  const monthTitle = firstDay.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const cells = [];
  for (let i = 0; i < startWeekday; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${month}-${String(day).padStart(2, '0')}`;
    cells.push({ day, dateStr, info: dataMap.get(dateStr) });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-slate-900">{monthTitle}</h3>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400 mb-1.5">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-14 rounded-lg bg-slate-50/60" />;
          }
          const isSelected = selectedDate === cell.dateStr;
          const total = cell.info?.total || 0;
          const pending = cell.info?.PENDING || 0;
          const confirmed = cell.info?.CONFIRMED || 0;

          return (
            <button
              key={cell.dateStr}
              type="button"
              onClick={() => onSelectDate?.(isSelected ? '' : cell.dateStr)}
              className={`h-14 rounded-xl border p-1.5 text-left transition flex flex-col justify-between ${
                isSelected
                  ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                  : 'border-slate-100 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className={`text-xs font-semibold ${
                  isSelected ? 'text-brand-700' : 'text-slate-700'
                }`}
              >
                {cell.day}
              </span>
              {total > 0 && (
                <div className="flex items-center gap-1 flex-wrap">
                  {confirmed > 0 && (
                    <span className="rounded bg-emerald-100 px-1 text-[10px] font-bold text-emerald-800">
                      {confirmed}
                    </span>
                  )}
                  {pending > 0 && (
                    <span className="rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-800">
                      {pending}
                    </span>
                  )}
                  {confirmed === 0 && pending === 0 && (
                    <span className="rounded bg-slate-100 px-1 text-[10px] font-medium text-slate-600">
                      {total}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-emerald-200" /> Confirmed
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded bg-amber-200" /> Pending
        </span>
        <span>Click a date to filter reservations</span>
      </div>
    </div>
  );
}
