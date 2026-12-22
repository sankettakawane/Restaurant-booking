import { useCallback, useEffect, useState } from 'react';
import { Search, Store } from 'lucide-react';
import { adminApi } from '../../api/admin.api.js';
import { ActiveBadge } from '../../components/common/Badge.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../utils/formatters.js';

export function AdminRestaurantsPage() {
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [isActive, setIsActive] = useState('');
  const [page, setPage] = useState(1);

  const [restaurants, setRestaurants] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  const [toggleTarget, setToggleTarget] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (search.trim()) params.search = search.trim();
      if (isActive !== '') params.isActive = isActive;

      const res = await adminApi.listRestaurants(params);
      setRestaurants(res.data.restaurants || []);
      setMeta(res.meta || null);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Failed to load restaurants',
        message: getErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, isActive, showToast]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setUpdating(true);
    try {
      await adminApi.updateRestaurantStatus(toggleTarget._id, !toggleTarget.isActive);
      showToast({
        type: 'success',
        title: `Restaurant ${!toggleTarget.isActive ? 'activated' : 'deactivated'}`,
      });
      setToggleTarget(null);
      await loadRestaurants();
    } catch (err) {
      showToast({ type: 'error', title: 'Update failed', message: getErrorMessage(err) });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Restaurant Directory</h1>
        <p className="text-sm text-slate-600">
          Audit all dining venues and control marketplace visibility.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by restaurant name, city, or cuisine..."
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={isActive}
            onChange={(e) => {
              setIsActive(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Loading restaurants..." />
      ) : restaurants.length === 0 ? (
        <EmptyState icon={Store} title="No restaurants found" />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Restaurant</th>
                  <th className="px-5 py-3">Owner</th>
                  <th className="px-5 py-3">Location</th>
                  <th className="px-5 py-3">Bookings</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {restaurants.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-500">
                        {r.cuisineTypes?.join(', ')} · {r.priceRange}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-900 font-medium">{r.ownerId?.name}</p>
                      <p className="text-xs text-slate-500">{r.ownerId?.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {r.address?.city}, {r.address?.state}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900">
                      {r.totalBookings ?? 0}
                    </td>
                    <td className="px-5 py-3.5">
                      <ActiveBadge isActive={r.isActive} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setToggleTarget(r)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          r.isActive
                            ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                            : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {r.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={handleConfirmToggle}
        loading={updating}
        variant={toggleTarget?.isActive ? 'danger' : 'primary'}
        title={toggleTarget?.isActive ? 'Deactivate Restaurant' : 'Activate Restaurant'}
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        message={`Are you sure you want to ${
          toggleTarget?.isActive ? 'deactivate' : 'activate'
        } "${toggleTarget?.name}"?`}
      />
    </div>
  );
}
