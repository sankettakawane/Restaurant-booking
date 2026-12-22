import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit, Plus, Power, Table2, Trash2 } from 'lucide-react';
import { restaurantApi } from '../../api/restaurant.api.js';
import { tableApi } from '../../api/table.api.js';
import { ActiveBadge, TableTypeBadge } from '../../components/common/Badge.jsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Modal } from '../../components/common/Modal.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { TABLE_TYPES, TABLE_TYPE_LABELS } from '../../utils/constants.js';
import { getErrorMessage } from '../../utils/formatters.js';

export function OwnerTablesPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [restaurants, setRestaurants] = useState([]);
  const [restaurantId, setRestaurantId] = useState(searchParams.get('restaurantId') || '');
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tablesLoading, setTablesLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [form, setForm] = useState({
    tableNumber: '',
    capacity: 4,
    tableType: TABLE_TYPES.INDOOR,
    isActive: true,
  });
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    restaurantApi
      .listMine({ limit: 50 })
      .then((res) => {
        const list = res.data.restaurants || [];
        setRestaurants(list);
        if (!restaurantId && list.length > 0) {
          setRestaurantId(list[0]._id);
        }
      })
      .catch((err) => showToast({ type: 'error', title: 'Error', message: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [restaurantId, showToast]);

  const loadTables = useCallback(async () => {
    if (!restaurantId) return;
    setTablesLoading(true);
    try {
      const res = await tableApi.listByRestaurant(restaurantId);
      setTables(res.data.tables || []);
    } catch (err) {
      showToast({ type: 'error', title: 'Error loading tables', message: getErrorMessage(err) });
    } finally {
      setTablesLoading(false);
    }
  }, [restaurantId, showToast]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  const openCreateModal = () => {
    setEditingTable(null);
    setForm({ tableNumber: '', capacity: 4, tableType: TABLE_TYPES.INDOOR, isActive: true });
    setModalOpen(true);
  };

  const openEditModal = (table) => {
    setEditingTable(table);
    setForm({
      tableNumber: table.tableNumber,
      capacity: table.capacity,
      tableType: table.tableType,
      isActive: table.isActive,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        tableNumber: form.tableNumber,
        capacity: Number(form.capacity),
        tableType: form.tableType,
        isActive: form.isActive,
      };
      if (editingTable) {
        await tableApi.update(restaurantId, editingTable._id, payload);
        showToast({ type: 'success', title: 'Table updated' });
      } else {
        await tableApi.create(restaurantId, payload);
        showToast({ type: 'success', title: 'Table created' });
      }
      setModalOpen(false);
      await loadTables();
    } catch (err) {
      showToast({ type: 'error', title: 'Save failed', message: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (table) => {
    try {
      await tableApi.toggleStatus(restaurantId, table._id, !table.isActive);
      showToast({
        type: 'success',
        title: `Table ${table.tableNumber} ${!table.isActive ? 'enabled' : 'disabled'}`,
      });
      await loadTables();
    } catch (err) {
      showToast({ type: 'error', title: 'Action failed', message: getErrorMessage(err) });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await tableApi.remove(restaurantId, deleteTarget._id);
      showToast({ type: 'success', title: `Table ${deleteTarget.tableNumber} deleted` });
      setDeleteTarget(null);
      await loadTables();
    } catch (err) {
      showToast({ type: 'error', title: 'Cannot delete table', message: getErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <PageLoader label="Loading tables..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Table Management</h1>
          <p className="text-sm text-slate-600">
            Configure seating capacity, table types, and availability per restaurant.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {restaurants.length > 0 && (
            <select
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium"
            >
              {restaurants.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}

          {restaurantId && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              Add Table
            </button>
          )}
        </div>
      </div>

      {!restaurantId ? (
        <EmptyState
          icon={Table2}
          title="No restaurants found"
          description="Create a restaurant first before adding tables."
        />
      ) : tablesLoading ? (
        <PageLoader label="Loading floor tables..." />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={Table2}
          title="No tables configured"
          description="Add indoor, outdoor, or window-side tables so customers can reserve them."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Add First Table
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-3.5">Table</th>
                  <th className="px-6 py-3.5">Capacity</th>
                  <th className="px-6 py-3.5">Type</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tables.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-4 font-bold text-slate-900">{t.tableNumber}</td>
                    <td className="px-6 py-4 text-slate-700">{t.capacity} seats</td>
                    <td className="px-6 py-4">
                      <TableTypeBadge tableType={t.tableType} />
                    </td>
                    <td className="px-6 py-4">
                      <ActiveBadge
                        isActive={t.isActive}
                        activeLabel="Enabled"
                        inactiveLabel="Disabled"
                      />
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {t.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTable ? `Edit Table ${editingTable.tableNumber}` : 'Add New Table'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Table Number / Label
            </label>
            <input
              type="text"
              required
              value={form.tableNumber}
              onChange={(e) => setForm((f) => ({ ...f, tableNumber: e.target.value }))}
              placeholder="e.g. T1, W-02, Patio-4"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Seating Capacity
              </label>
              <input
                type="number"
                min={1}
                max={30}
                required
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Table Type</label>
              <select
                value={form.tableType}
                onChange={(e) => setForm((f) => ({ ...f, tableType: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              >
                {Object.values(TABLE_TYPES).map((type) => (
                  <option key={type} value={type}>
                    {TABLE_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Table enabled for customer bookings
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Table'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Table"
        confirmLabel="Delete"
        message={`Are you sure you want to delete Table ${deleteTarget?.tableNumber}? Tables with active upcoming bookings cannot be deleted.`}
      />
    </div>
  );
}
