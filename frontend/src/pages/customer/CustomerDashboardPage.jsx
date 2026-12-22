import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock, MapPin, Users, XCircle } from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { StatusBadge, TableTypeBadge } from '../../components/common/Badge.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { BOOKING_STATUS } from '../../utils/constants.js';
import {
  formatDateReadable,
  formatDateTimeReadable,
  formatTime12h,
  getErrorMessage,
} from '../../utils/formatters.js';

const TABS = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function CustomerDashboardPage() {
  const { showToast } = useToast();
  const { refreshNotifications } = useNotifications();

  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [bookings, setBookings] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detailBooking, setDetailBooking] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await bookingApi.listMine({ tab, page, limit: 8 });
      setBookings(res.data.bookings || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load reservations'));
    } finally {
      setLoading(false);
    }
  }, [tab, page]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const canCancel = (booking) =>
    [BOOKING_STATUS.PENDING, BOOKING_STATUS.CONFIRMED].includes(booking.status) &&
    new Date() <= new Date(booking.cancellationDeadlineAt);

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await bookingApi.cancelByCustomer(cancelTarget._id, cancelReason);
      showToast({
        type: 'success',
        title: 'Reservation Cancelled',
        message: `Booking ${cancelTarget.bookingCode} has been cancelled.`,
      });
      setCancelTarget(null);
      setCancelReason('');
      await Promise.all([loadBookings(), refreshNotifications()]);
    } catch (err) {
      showToast({ type: 'error', title: 'Cancellation Failed', message: getErrorMessage(err) });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">My Reservations</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track upcoming dining reservations, view past visits, or manage cancellations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/profile"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Profile Settings
          </Link>
          <Link
            to="/restaurants"
            className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Book a Table
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-2 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
              tab === t.id
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <PageLoader label="Loading your reservations..." />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={`No ${tab} reservations`}
          description={
            tab === 'upcoming'
              ? 'Discover restaurants and reserve your next table in seconds.'
              : `You don't have any ${tab} reservations.`
          }
          action={
            tab === 'upcoming' ? (
              <Link
                to="/restaurants"
                className="inline-block rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Explore Restaurants
              </Link>
            ) : null
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {bookings.map((booking) => {
              const cancellable = canCancel(booking);
              const isActive = [BOOKING_STATUS.PENDING, BOOKING_STATUS.CONFIRMED].includes(
                booking.status
              );
              return (
                <div
                  key={booking._id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {booking.bookingCode}
                      </span>
                      <StatusBadge status={booking.status} />
                      <TableTypeBadge tableType={booking.tableId?.tableType} />
                    </div>

                    <h3 className="text-lg font-bold text-slate-900">
                      {booking.restaurantId?.name || 'Restaurant'}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-slate-400" />
                        {formatDateReadable(booking.bookingDate)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-4 w-4 text-slate-400" />
                        {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-4 w-4 text-slate-400" />
                        Table {booking.tableId?.tableNumber} · {booking.guests} guests
                      </span>
                    </div>

                    {booking.restaurantId?.address && (
                      <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {booking.restaurantId.address.street}, {booking.restaurantId.address.city}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDetailBooking(booking)}
                      className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      View Details
                    </button>

                    {isActive && (
                      <button
                        type="button"
                        disabled={!cancellable}
                        title={
                          cancellable
                            ? 'Cancel reservation'
                            : 'Cancellation deadline has passed'
                        }
                        onClick={() => setCancelTarget(booking)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailBooking)}
        onClose={() => setDetailBooking(null)}
        title={`Reservation ${detailBooking?.bookingCode || ''}`}
      >
        {detailBooking && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Status</span>
              <StatusBadge status={detailBooking.status} />
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Restaurant</span>
              <span className="font-semibold text-slate-900">
                {detailBooking.restaurantId?.name}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date &amp; Time</span>
              <span>
                {formatDateReadable(detailBooking.bookingDate)},{' '}
                {formatTime12h(detailBooking.startTime)} – {formatTime12h(detailBooking.endTime)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Table &amp; Party</span>
              <span>
                Table {detailBooking.tableId?.tableNumber} ({detailBooking.guests} guests)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Cancellation Cutoff</span>
              <span>{formatDateTimeReadable(detailBooking.cancellationDeadlineAt)}</span>
            </div>
            {detailBooking.specialRequests && (
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-semibold text-slate-500">Special Requests</p>
                <p className="mt-0.5 text-slate-700">{detailBooking.specialRequests}</p>
              </div>
            )}
            {detailBooking.cancellationReason && (
              <div className="rounded-xl bg-rose-50 p-3">
                <p className="text-xs font-semibold text-rose-700">Cancellation Reason</p>
                <p className="mt-0.5 text-rose-800">{detailBooking.cancellationReason}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        onConfirm={handleConfirmCancel}
        loading={cancelling}
        title="Cancel Reservation"
        confirmLabel="Confirm Cancellation"
        message={`Are you sure you want to cancel your reservation at ${cancelTarget?.restaurantId?.name} (${cancelTarget?.bookingDate} at ${cancelTarget?.startTime})?`}
      >
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Optional reason for cancellation"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
        />
      </ConfirmDialog>
    </div>
  );
}
