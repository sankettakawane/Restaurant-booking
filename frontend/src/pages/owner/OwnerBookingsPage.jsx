import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CalendarCheck, Search, X } from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { restaurantApi } from '../../api/restaurant.api.js';
import { StatusBadge, TableTypeBadge } from '../../components/common/Badge.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { BookingCalendar } from '../../components/dashboard/BookingCalendar.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { BOOKING_STATUS } from '../../utils/constants.js';
import { formatDateReadable, formatTime12h, getErrorMessage } from '../../utils/formatters.js';

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function OwnerBookingsPage() {
  const location = useLocation();
  const { showToast } = useToast();
  const { refreshNotifications } = useNotifications();

  const [restaurants, setRestaurants] = useState([]);
  const [restaurantId, setRestaurantId] = useState('');
  const [loading, setLoading] = useState(true);

  const [month, setMonth] = useState(getCurrentMonth);
  const [calendarDays, setCalendarDays] = useState([]);

  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState(() => new URLSearchParams(location.search).get('search') || '');
  const [page, setPage] = useState(1);

  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [listLoading, setListLoading] = useState(false);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    restaurantApi
      .listMine({ limit: 50 })
      .then((res) => {
        const list = res.data.restaurants || [];
        setRestaurants(list);
        if (list.length > 0) setRestaurantId(list[0]._id);
      })
      .catch((err) => showToast({ type: 'error', title: 'Error', message: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [showToast]);

  const loadCalendar = useCallback(async () => {
    if (!restaurantId) return;
    try {
      const res = await bookingApi.getCalendar(restaurantId, month);
      setCalendarDays(res.data.days || []);
    } catch {
      setCalendarDays([]);
    }
  }, [restaurantId, month]);

  const loadBookings = useCallback(async () => {
    if (!restaurantId) return;
    setListLoading(true);
    try {
      const params = { page, limit: 12 };
      if (date) params.date = date;
      if (status) params.status = status;
      if (search.trim()) params.search = search.trim();

      const res = await bookingApi.listByRestaurant(restaurantId, params);
      setBookings(res.data.bookings || []);
      setMeta(res.meta || null);
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to load bookings', message: getErrorMessage(err) });
    } finally {
      setListLoading(false);
    }
  }, [restaurantId, page, date, status, search, showToast]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const updateStatus = async (bookingId, nextStatus, reason = '') => {
    setActionLoading(true);
    try {
      await bookingApi.updateStatus(bookingId, { status: nextStatus, reason });
      showToast({ type: 'success', title: `Reservation marked as ${nextStatus}` });
      setRejectTarget(null);
      setRejectReason('');
      await Promise.all([loadBookings(), loadCalendar(), refreshNotifications()]);
    } catch (err) {
      showToast({ type: 'error', title: 'Status update failed', message: getErrorMessage(err) });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <PageLoader label="Loading reservations..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reservations &amp; Calendar</h1>
          <p className="text-sm text-slate-600">
            Confirm, reject, complete, or mark no-shows across your reservations.
          </p>
        </div>

        {restaurants.length > 0 && (
          <select
            value={restaurantId}
            onChange={(e) => {
              setRestaurantId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium"
          >
            {restaurants.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {!restaurantId ? (
        <EmptyState
          icon={CalendarCheck}
          title="No restaurants found"
          description="Create a restaurant first to manage its reservations."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Calendar Sidebar */}
          <div className="lg:col-span-4">
            <BookingCalendar
              month={month}
              onMonthChange={setMonth}
              daysData={calendarDays}
              selectedDate={date}
              onSelectDate={(d) => {
                setDate(d);
                setPage(1);
              }}
            />
          </div>

          {/* Filter & Data Grid */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Code, guest name, or email..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-3 flex gap-1.5">
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
                >
                  <option value="">All Status</option>
                  {Object.values(BOOKING_STATUS).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                {(date || status || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDate('');
                      setStatus('');
                      setSearch('');
                      setPage(1);
                    }}
                    className="rounded-xl border border-slate-300 px-2.5 text-slate-500 hover:bg-slate-50"
                    title="Clear filters"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {listLoading ? (
              <PageLoader label="Loading reservations..." />
            ) : bookings.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                title="No matching reservations"
                description="Adjust your date, status, or search filter."
              />
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Booking / Guest</th>
                        <th className="px-4 py-3">Date &amp; Time</th>
                        <th className="px-4 py-3">Table</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {bookings.map((b) => (
                        <tr key={b._id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3.5">
                            <span className="font-mono text-xs font-bold text-slate-500">
                              {b.bookingCode}
                            </span>
                            <p className="font-semibold text-slate-900">{b.customerId?.name}</p>
                            <p className="text-xs text-slate-500">{b.customerId?.email}</p>
                            {b.specialRequests && (
                              <p className="mt-1 text-xs italic text-slate-600">
                                “{b.specialRequests}”
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-medium text-slate-900">
                              {formatDateReadable(b.bookingDate)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formatTime12h(b.startTime)} – {formatTime12h(b.endTime)}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-medium text-slate-800">
                              Table {b.tableId?.tableNumber} ({b.guests}p)
                            </p>
                            <TableTypeBadge tableType={b.tableId?.tableType} />
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <StatusBadge status={b.status} />
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                            {b.status === BOOKING_STATUS.PENDING && (
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => setRejectTarget(b)}
                                className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                Cancel
                              </button>
                            )}
                            {b.status === BOOKING_STATUS.CONFIRMED && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => updateStatus(b._id, BOOKING_STATUS.COMPLETED)}
                                  className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => updateStatus(b._id, BOOKING_STATUS.NO_SHOW)}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  No-Show
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => setRejectTarget(b)}
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="px-4 pb-4">
                  <Pagination meta={meta} onPageChange={setPage} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onClose={() => {
          setRejectTarget(null);
          setRejectReason('');
        }}
        onConfirm={() => updateStatus(rejectTarget._id, BOOKING_STATUS.CANCELLED, rejectReason)}
        loading={actionLoading}
        title="Cancel / Reject Reservation"
        confirmLabel="Confirm Cancellation"
        message={`Cancel reservation ${rejectTarget?.bookingCode} for ${rejectTarget?.customerId?.name}?`}
      >
        <input
          type="text"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Optional reason (sent to customer)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </ConfirmDialog>
    </div>
  );
}
