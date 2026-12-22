import { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock, Store, Table2, Users } from 'lucide-react';
import { adminApi } from '../../api/admin.api.js';
import { ActiveBadge } from '../../components/common/Badge.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../utils/formatters.js';

export function AdminOverviewPage() {
  const { showToast } = useToast();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminApi
      .getStats()
      .then((res) => setStats(res.data))
      .catch((err) => showToast({ type: 'error', title: 'Error', message: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [showToast]);

  if (loading || !stats) return <PageLoader label="Loading platform metrics..." />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Statistics</h1>
        <p className="text-sm text-slate-600">
          System-wide metrics across users, dining venues, and reservations
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Users"
          value={stats.users.total}
          icon={Users}
          tone="brand"
          helper={`${stats.users.customers} customers · ${stats.users.owners} owners`}
        />
        <StatCard
          label="Restaurants"
          value={stats.restaurants.total}
          icon={Store}
          tone="emerald"
          helper={`${stats.restaurants.active} active · ${stats.restaurants.inactive} inactive`}
        />
        <StatCard
          label="Configured Tables"
          value={stats.restaurants.totalTables}
          icon={Table2}
        />
        <StatCard
          label="Total Bookings"
          value={stats.bookings.total}
          icon={CalendarCheck}
          tone="sky"
          helper={`${stats.bookings.createdToday} created today (UTC)`}
        />
        <StatCard
          label="Pending Bookings"
          value={stats.bookings.pending}
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Confirmed / Completed"
          value={stats.bookings.confirmed + stats.bookings.completed}
          icon={CheckCircle2}
          tone="emerald"
          helper={`${stats.bookings.cancelled} cancelled · ${stats.bookings.noShow} no-show`}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Top Restaurants by Bookings</h2>

        {stats.topRestaurants.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No booking activity yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Restaurant</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Bookings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.topRestaurants.map((r) => (
                  <tr key={r._id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{r.name}</td>
                    <td className="px-4 py-3 text-slate-600">{r.city}</td>
                    <td className="px-4 py-3">
                      <ActiveBadge isActive={r.isActive} />
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {r.totalBookings}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
