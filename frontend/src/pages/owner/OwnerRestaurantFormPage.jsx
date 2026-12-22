import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2, Upload } from 'lucide-react';
import { restaurantApi } from '../../api/restaurant.api.js';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { COMMON_TIMEZONES, DAYS_OF_WEEK, PRICE_RANGES } from '../../utils/constants.js';
import { getErrorMessage, resolveAssetUrl } from '../../utils/formatters.js';

const INITIAL_FORM = {
  name: '',
  description: '',
  menu: '',
  cuisineText: 'Italian, Mediterranean',
  priceRange: '$$',
  street: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'USA',
  phone: '',
  timezone: 'America/New_York',
  operatingDays: [1, 2, 3, 4, 5, 6],
  openingTime: '11:00',
  closingTime: '22:00',
  reservationDurationMinutes: 90,
  slotIntervalMinutes: 30,
  cancellationCutoffMinutes: 120,
};

function toMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function OwnerRestaurantFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [form, setForm] = useState(INITIAL_FORM);
  const [images, setImages] = useState([]);
  const [menuImages, setMenuImages] = useState([]);
  const [menuCategory, setMenuCategory] = useState('Food');
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingMenu, setUploadingMenu] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isEditing) return;
    restaurantApi
      .getOwnerDetail(id)
      .then((res) => {
        const r = res.data.restaurant;
        setForm({
          name: r.name || '',
          description: r.description || '',
          menu: r.menu || '',
          cuisineText: (r.cuisineTypes || []).join(', '),
          priceRange: r.priceRange || '$$',
          street: r.address?.street || '',
          city: r.address?.city || '',
          state: r.address?.state || '',
          postalCode: r.address?.postalCode || '',
          country: r.address?.country || 'USA',
          phone: r.phone || '',
          timezone: r.timezone || 'UTC',
          operatingDays: r.operatingDays || [1, 2, 3, 4, 5],
          openingTime: r.openingTime || '11:00',
          closingTime: r.closingTime || '22:00',
          reservationDurationMinutes: r.reservationDurationMinutes || 90,
          slotIntervalMinutes: r.slotIntervalMinutes || 30,
          cancellationCutoffMinutes: r.cancellationCutoffMinutes ?? 120,
        });
        setImages(r.images || []);
        setMenuImages(
          r.menuPages?.length
            ? r.menuPages.map((page) => ({ imagePath: page.imagePath, category: page.category || 'Menu' }))
            : (r.menuImages || []).map((imagePath) => ({ imagePath, category: 'Menu' }))
        );
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load restaurant')))
      .finally(() => setLoading(false));
  }, [id, isEditing]);

  const toggleDay = (dayVal) => {
    setForm((prev) => {
      const exists = prev.operatingDays.includes(dayVal);
      const nextDays = exists
        ? prev.operatingDays.filter((d) => d !== dayVal)
        : [...prev.operatingDays, dayVal].sort((a, b) => a - b);
      return { ...prev, operatingDays: nextDays };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const closesAtMidnight = form.closingTime === '00:00' && form.openingTime !== '00:00';
    if (!closesAtMidnight && toMinutes(form.closingTime) <= toMinutes(form.openingTime)) {
      showToast({
        type: 'error',
        title: 'Invalid restaurant hours',
        message: 'Closing time must be later than opening time. Select 12:00 AM to close at midnight.',
      });
      return;
    }

    setSaving(true);

    const payload = {
      name: form.name,
      description: form.description,
      menu: form.menu,
      cuisineTypes: form.cuisineText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      priceRange: form.priceRange,
      address: {
        street: form.street,
        city: form.city,
        state: form.state,
        postalCode: form.postalCode,
        country: form.country,
      },
      phone: form.phone,
      timezone: form.timezone,
      operatingDays: form.operatingDays,
      openingTime: form.openingTime,
      closingTime: form.closingTime,
      reservationDurationMinutes: Number(form.reservationDurationMinutes),
      slotIntervalMinutes: Number(form.slotIntervalMinutes),
      cancellationCutoffMinutes: Number(form.cancellationCutoffMinutes),
    };

    try {
      if (isEditing) {
        await restaurantApi.update(id, payload);
        showToast({ type: 'success', title: 'Restaurant updated' });
        navigate('/owner/restaurants');
      } else {
        const res = await restaurantApi.create(payload);
        showToast({
          type: 'success',
          title: 'Restaurant created',
          message: 'Now you can upload photos or add tables.',
        });
        navigate(`/owner/restaurants/${res.data.restaurant._id}/edit`, { replace: true });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: isEditing ? 'Could not save changes' : 'Could not create restaurant',
        message: getErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !isEditing) return;

    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append('images', file));

    setUploading(true);
    try {
      const res = await restaurantApi.uploadImages(id, formData);
      setImages(res.data.restaurant.images || []);
      showToast({ type: 'success', title: 'Images uploaded' });
    } catch (err) {
      showToast({ type: 'error', title: 'Upload failed', message: getErrorMessage(err) });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = async (imagePath) => {
    try {
      const res = await restaurantApi.removeImage(id, imagePath);
      setImages(res.data.restaurant.images || []);
      showToast({ type: 'success', title: 'Image removed' });
    } catch (err) {
      showToast({ type: 'error', title: 'Removal failed', message: getErrorMessage(err) });
    }
  };

  const handleMenuImageUpload = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !isEditing) return;

    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append('images', file));

    setUploadingMenu(true);
    try {
      const res = await restaurantApi.uploadMenuImages(id, formData, menuCategory);
      setMenuImages(
        res.data.restaurant.menuPages?.map((page) => ({
          imagePath: page.imagePath,
          category: page.category || 'Menu',
        })) || []
      );
      showToast({ type: 'success', title: 'Menu images uploaded' });
    } catch (err) {
      showToast({ type: 'error', title: 'Menu upload failed', message: getErrorMessage(err) });
    } finally {
      setUploadingMenu(false);
      e.target.value = '';
    }
  };

  const handleRemoveMenuImage = async (imagePath) => {
    try {
      const res = await restaurantApi.removeMenuImage(id, imagePath);
      setMenuImages(
        res.data.restaurant.menuPages?.map((page) => ({
          imagePath: page.imagePath,
          category: page.category || 'Menu',
        })) || []
      );
      showToast({ type: 'success', title: 'Menu image removed' });
    } catch (err) {
      showToast({ type: 'error', title: 'Removal failed', message: getErrorMessage(err) });
    }
  };

  if (loading) return <PageLoader label="Loading restaurant configuration..." />;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/owner/restaurants"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isEditing ? 'Edit Restaurant' : 'Create Restaurant'}
          </h1>
          <p className="text-sm text-slate-600">
            Configure venue profile, operating schedule, and reservation rules
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Restaurant Name
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Menu</label>
            <textarea
              rows={5}
              maxLength={10000}
              value={form.menu}
              onChange={(e) => setForm((f) => ({ ...f, menu: e.target.value }))}
              placeholder={'Add menu items and prices, one per line.\nExample: Margherita Pizza — ₹350'}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Cuisine Types (comma separated)
            </label>
            <input
              type="text"
              required
              value={form.cuisineText}
              onChange={(e) => setForm((f) => ({ ...f, cuisineText: e.target.value }))}
              placeholder="Italian, Seafood"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Price Range</label>
              <select
                value={form.priceRange}
                onChange={(e) => setForm((f) => ({ ...f, priceRange: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              >
                {PRICE_RANGES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Address */}
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Address</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Street</label>
              <input
                type="text"
                required
                value={form.street}
                onChange={(e) => setForm((f) => ({ ...f, street: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
              <input
                type="text"
                required
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Postal Code</label>
              <input
                type="text"
                required
                value={form.postalCode}
                onChange={(e) => setForm((f) => ({ ...f, postalCode: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
              <input
                type="text"
                required
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Hours & Policies */}
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Hours &amp; Reservation Rules</h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">Operating Days</label>
            <div className="flex flex-wrap gap-2">
              {DAYS_OF_WEEK.map((day) => {
                const active = form.operatingDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    onClick={() => toggleDay(day.value)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Timezone</label>
              <select
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Opening Time (24-hour)
              </label>
              <input
                type="time"
                required
                value={form.openingTime}
                onChange={(e) => setForm((f) => ({ ...f, openingTime: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Closing Time (24-hour)
              </label>
              <input
                type="time"
                required
                value={form.closingTime}
                onChange={(e) => setForm((f) => ({ ...f, closingTime: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Select 12:00 AM to close at midnight. For 10:00 PM, enter 22:00.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Dining Duration (min)
              </label>
              <input
                type="number"
                min={30}
                max={240}
                required
                value={form.reservationDurationMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, reservationDurationMinutes: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Slot Interval (min)
              </label>
              <input
                type="number"
                min={15}
                max={120}
                required
                value={form.slotIntervalMinutes}
                onChange={(e) => setForm((f) => ({ ...f, slotIntervalMinutes: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cancellation Cutoff (min)
              </label>
              <input
                type="number"
                min={0}
                max={1440}
                required
                value={form.cancellationCutoffMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, cancellationCutoffMinutes: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
          <Link
            to="/owner/restaurants"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Restaurant'}
          </button>
        </div>
      </form>

      {/* Photo Manager (Edit Mode) */}
      {isEditing && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Restaurant Photos</h2>
              <p className="text-xs text-slate-500">
                Upload JPEG, PNG, or WebP images (max 5MB each)
              </p>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Upload Images'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          {images.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
              No images uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {images.map((img) => (
                <div
                  key={img}
                  className="group relative h-32 overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                >
                  <img
                    src={resolveAssetUrl(img)}
                    alt="Restaurant venue"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(img)}
                    className="absolute top-2 right-2 rounded-lg bg-rose-600 p-1.5 text-white opacity-90 hover:opacity-100 shadow-sm"
                    aria-label="Remove image"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isEditing && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Menu Photos</h2>
              <p className="text-xs text-slate-500">
                Upload menu page scans by category. Customers will see category cards in the Menu tab.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <select
                value={menuCategory}
                onChange={(e) => setMenuCategory(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                aria-label="Menu category"
              >
                {['Food', 'Beverages', 'Desserts', 'Specials', 'Other'].map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                <Upload className="h-4 w-4" />
                {uploadingMenu ? 'Uploading...' : `Upload ${menuCategory} Pages`}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleMenuImageUpload}
                  disabled={uploadingMenu}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {menuImages.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
              No menu photos uploaded yet. You can also add a text menu in the Menu field above.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {menuImages.map(({ imagePath, category }) => (
                <div key={imagePath} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <img
                    src={resolveAssetUrl(imagePath)}
                    alt={`${category} menu page`}
                    className="h-48 w-full object-contain"
                  />
                  <p className="px-2 pb-2 text-center text-xs text-slate-500">{category}</p>
                  <button
                    type="button"
                    onClick={() => handleRemoveMenuImage(imagePath)}
                    className="absolute right-2 top-2 rounded-lg bg-rose-600 p-1.5 text-white opacity-90 shadow-sm hover:opacity-100"
                    aria-label="Remove menu image"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
