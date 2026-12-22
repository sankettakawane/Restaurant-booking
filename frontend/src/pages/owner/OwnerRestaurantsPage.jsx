import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit, MapPin, Plus, Power, Store, Table2 } from 'lucide-react';
import { restaurantApi } from '../../api/restaurant.api.js';
import { ActiveBadge } from '../../components/common/Badge.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatTime12h, getErrorMessage, resolveAssetUrl } from '../../utils/formatters.js';

export function OwnerRestaurantsPage() {
  const { showToast } = useToast();
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    try {
      const res = await restaurantApi.listMine({ limit: 50 });
      setRestaurants(res.data.restaurants || []);
    } catch (err) {
      showToast({ type: 'error', title: 'Error', message: getErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const handleToggleStatus = async () => {
    if (!toggleTarget) return;
    setUpdating(true);
    try {
      const nextStatus = !toggleTarget.isActive;
      await restaurantApi.toggleStatus(toggleTarget._id, nextStatus);
      showToast({
        type: 'success',
        title: nextStatus ? 'Restaurant Activated' : 'Restaurant Deactivated',
      });
      setToggleTarget(null);
      await loadRestaurants();
    } catch (err) {
      showToast({ type: 'error', title: 'Update failed', message: getErrorMessage(err) });
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <PageLoader label="Loading your restaurants..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Restaurants</h1>
          <p className="text-sm text-slate-600">
            Configure venue details, operating hours, photos, and active status.
          </p>
        </div>
        <Link
          to="/owner/restaurants/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <Plus className="h-4 w-4" />
          Add Restaurant
        </Link>
      </div>

      {restaurants.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No restaurants created yet"
          description="Add your first dining venue to begin accepting table reservations."
          action={
            <Link
              to="/owner/restaurants/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Create Restaurant
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {restaurants.map((r) => (
            <div
              key={r._id}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col"
            >
              <div className="flex items-start gap-4 p-5">
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                  {r.images?.[0] ? (
                    <img
                      src={resolveAssetUrl(r.images[0])}
                      alt={r.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Store className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold text-slate-900 truncate">{r.name}</h3>
                    <ActiveBadge isActive={r.isActive} />
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    {r.address?.city}, {r.address?.state} · {r.priceRange}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    {formatTime12h(r.openingTime)} – {formatTime12h(r.closingTime)} ({r.timezone})
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {r.activeTables} active / {r.totalTables} total tables
                  </p>
                </div>
              </div>

              <div className="mt-auto border-t border-slate-100 bg-slate-50/70 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link
                    to={`/owner/restaurants/${r._id}/edit`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    Edit &amp; Photos
                  </Link>
                  <Link
                    to={`/owner/tables?restaurantId=${r._id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Table2 className="h-3.5 w-3.5" />
                    Tables
                  </Link>
                </div>

                <button
                  type="button"
                  onClick={() => setToggleTarget(r)}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    r.isActive
                      ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  {r.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleToggleStatus}
        loading={updating}
        variant={toggleTarget?.isActive ? 'danger' : 'primary'}
        title={toggleTarget?.isActive ? 'Deactivate Restaurant' : 'Activate Restaurant'}
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        message={
          toggleTarget?.isActive
            ? `Deactivating "${toggleTarget?.name}" hides it from public customer discovery and blocks new bookings.`
            : `Activating "${toggleTarget?.name}" makes it visible for public discovery and reservations.`
        }
      />
    </div>
  );
}
