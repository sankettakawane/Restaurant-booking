import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Store,
  Table2,
  XCircle,
} from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { restaurantApi } from '../../api/restaurant.api.js';
import { StatusBadge } from '../../components/common/Badge.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { BOOKING_STATUS } from '../../utils/constants.js';
import { formatDateReadable, formatTime12h, getErrorMessage } from '../../utils/formatters.js';

export function OwnerOverviewPage() {
  const { showToast } = useToast();
  const { refreshNotifications } = useNotifications();

  const [restaurants, setRestaurants] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [stats, setStats] = useState(null);
  const [upcoming, setUpcoming] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dashLoading, setDashLoading] = useState(false);

  useEffect(() => {
    restaurantApi
      .listMine({ limit: 50 })
      .then((res) => {
        const list = res.data.restaurants || [];
        setRestaurants(list);
        if (list.length > 0) setSelectedId(list[0]._id);
      })
      .catch((err) => showToast({ type: 'error', title: 'Error', message: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [showToast]);

  const loadDashboard = useCallback(async () => {
    if (!selectedId) return;
    setDashLoading(true);
    try {
      const res = await bookingApi.listByRestaurant(selectedId, { limit: 5 });
      setStats(res.data.stats);
      setUpcoming(res.data.upcomingBookings || []);
    } catch (err) {
      showToast({ type: 'error', title: 'Failed to load metrics', message: getErrorMessage(err) });
    } finally {
      setDashLoading(false);
    }
  }, [selectedId, showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleQuickStatus = async (bookingId, status) => {
    try {
      await bookingApi.updateStatus(bookingId, { status });
      showToast({ type: 'success', title: `Reservation ${status.toLowerCase()}` });
      await Promise.all([loadDashboard(), refreshNotifications()]);
    } catch (err) {
      showToast({ type: 'error', title: 'Action failed', message: getErrorMessage(err) });
    }
  };

  if (loading) return <PageLoader label="Loading Owner Studio..." />;

  if (restaurants.length === 0) {
    return (
      <EmptyState
        icon={Store}
        title="Welcome to Owner Studio"
        description="Create your first restaurant to configure tables, operating hours, and start accepting reservations."
        action={
          <Link
            to="/owner/restaurants/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Create Restaurant
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Owner Overview</h1>
          <p className="text-sm text-slate-600">
            Real-time reservation metrics and upcoming seating schedule
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium focus:border-brand-500 focus:outline-none"
          >
            {restaurants.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name}
              </option>
            ))}
          </select>

          <Link
            to="/owner/restaurants/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            New Venue
          </Link>
        </div>
      </div>

      {dashLoading || !stats ? (
        <PageLoader label="Loading dashboard metrics..." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Total Bookings"
              value={stats.totalBookings}
              icon={CalendarCheck}
              tone="brand"
            />
            <StatCard
              label="Today's Bookings"
              value={stats.todaysBookings}
              icon={CalendarClock}
              tone="sky"
            />
            <StatCard
              label="Pending Bookings"
              value={stats.pendingBookings}
              icon={Clock}
              tone="amber"
            />
            <StatCard
              label="Confirmed Bookings"
              value={stats.confirmedBookings}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              label="Cancelled Bookings"
              value={stats.cancelledBookings}
              icon={XCircle}
              tone="rose"
            />
            <StatCard
              label="Available Tables"
              value={stats.availableTables}
              icon={Table2}
              helper="Currently active tables"
            />
          </div>

          {/* Upcoming Reservations */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900">Upcoming Reservations</h2>
              <Link
                to="/owner/bookings"
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                Manage all →
              </Link>
            </div>

            {upcoming.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No upcoming active reservations for this restaurant.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcoming.map((b) => (
                  <div
                    key={b._id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500">
                          {b.bookingCode}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {b.customerId?.name || 'Customer'} · {b.guests} guests (Table{' '}
                        {b.tableId?.tableNumber})
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateReadable(b.bookingDate)} · {formatTime12h(b.startTime)} –{' '}
                        {formatTime12h(b.endTime)}
                      </p>
                    </div>

                    {b.status === BOOKING_STATUS.PENDING && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickStatus(b._id, BOOKING_STATUS.CANCELLED)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
