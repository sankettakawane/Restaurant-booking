import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CalendarDays, CheckCircle2, Clock, MapPin, Users } from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { StatusBadge, TableTypeBadge } from '../../components/common/Badge.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import {
  formatDateReadable,
  formatDateTimeReadable,
  formatTime12h,
  getErrorMessage,
} from '../../utils/formatters.js';

export function BookingConfirmationPage() {
  const { id } = useParams();
  const location = useLocation();
  const [booking, setBooking] = useState(location.state?.booking || null);
  const [loading, setLoading] = useState(!location.state?.booking);
  const [error, setError] = useState('');

  useEffect(() => {
    if (booking) return;
    bookingApi
      .getById(id)
      .then((res) => setBooking(res.data.booking))
      .catch((err) => setError(getErrorMessage(err, 'Could not load booking confirmation')))
      .finally(() => setLoading(false));
  }, [id, booking]);

  if (loading) return <PageLoader label="Loading reservation confirmation..." />;

  if (error || !booking) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Reservation Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
        <Link
          to="/dashboard"
          className="mt-6 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to My Reservations
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-center border-b border-slate-100 pb-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Reservation Confirmed</h1>
          <p className="mt-1 text-sm text-slate-600">
            Reference Code:{' '}
            <span className="font-mono font-bold text-slate-900">{booking.bookingCode}</span>
          </p>
          <div className="mt-3">
            <StatusBadge status={booking.status} />
          </div>
        </div>

        <div className="py-6 space-y-4 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Restaurant</span>
            <span className="font-semibold text-slate-900">{booking.restaurantId?.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-slate-400" />
              Address
            </span>
            <span className="text-right text-slate-700">
              {booking.restaurantId?.address?.street}, {booking.restaurantId?.address?.city}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4 text-slate-400" />
              Date
            </span>
            <span className="font-medium text-slate-900">
              {formatDateReadable(booking.bookingDate)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-slate-400" />
              Time
            </span>
            <span className="font-medium text-slate-900">
              {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-slate-400" />
              Table &amp; Party
            </span>
            <span className="flex items-center gap-2 font-medium text-slate-900">
              Table {booking.tableId?.tableNumber} ({booking.guests} guests)
              <TableTypeBadge tableType={booking.tableId?.tableType} />
            </span>
          </div>
          {booking.specialRequests && (
            <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
              <p className="text-xs font-semibold text-slate-500 mb-1">Special Requests</p>
              <p>{booking.specialRequests}</p>
            </div>
          )}
          <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            Free cancellation deadline: {formatDateTimeReadable(booking.cancellationDeadlineAt)}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
          <Link
            to="/dashboard"
            className="flex-1 rounded-xl bg-brand-600 py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-700"
          >
            View My Reservations
          </Link>
          <Link
            to="/restaurants"
            className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Browse More Restaurants
          </Link>
        </div>
      </div>
    </div>
  );
}
