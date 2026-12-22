import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Mail, Phone, Search, Users } from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { restaurantApi } from '../../api/restaurant.api.js';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../utils/formatters.js';

export function OwnerCustomersPage() {
  const { showToast } = useToast();
  const [restaurants, setRestaurants] = useState([]);
  const [restaurantId, setRestaurantId] = useState('');
  const [customers, setCustomers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loadingRestaurants, setLoadingRestaurants] = useState(true);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  useEffect(() => {
    restaurantApi
      .listMine({ limit: 100 })
      .then((response) => {
        const ownedRestaurants = response.data.restaurants || [];
        setRestaurants(ownedRestaurants);
        if (ownedRestaurants.length) setRestaurantId(ownedRestaurants[0]._id);
      })
      .catch((error) => {
        showToast({ type: 'error', title: 'Could not load restaurants', message: getErrorMessage(error) });
      })
      .finally(() => setLoadingRestaurants(false));
  }, [showToast]);

  const loadCustomers = useCallback(async () => {
    if (!restaurantId) {
      setCustomers([]);
      setMeta(null);
      return;
    }

    setLoadingCustomers(true);
    try {
      const params = { page, limit: 20 };
      if (search.trim()) params.search = search.trim();
      const response = await bookingApi.listRestaurantCustomers(restaurantId, params);
      setCustomers(response.data.customers || []);
      setMeta(response.meta || null);
    } catch (error) {
      showToast({ type: 'error', title: 'Could not load customers', message: getErrorMessage(error) });
    } finally {
      setLoadingCustomers(false);
    }
  }, [restaurantId, page, search, showToast]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  if (loadingRestaurants) return <PageLoader label="Loading restaurant customers..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-700">Guest relationships</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Customers</h1>
          <p className="mt-1 text-sm text-slate-600">
            Contact guests and review their reservation history at your restaurants.
          </p>
        </div>
        {restaurants.length > 0 && (
          <label className="text-sm font-medium text-slate-700">
            Restaurant
            <select
              value={restaurantId}
              onChange={(event) => {
                setRestaurantId(event.target.value);
                setPage(1);
              }}
              className="mt-1 block w-full min-w-56 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {restaurants.map((restaurant) => (
                <option key={restaurant._id} value={restaurant._id}>{restaurant.name}</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {restaurants.length === 0 ? (
        <EmptyState
          icon={Users}
          title="Create a restaurant first"
          description="Customers appear here after they make reservations at one of your restaurants."
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Matching customers</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">{meta?.total ?? customers.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:col-span-2">
              <label className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2.5 focus-within:border-brand-500">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search name, email, or phone"
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
            </div>
          </div>

          {loadingCustomers ? (
            <PageLoader label="Loading customers..." />
          ) : customers.length === 0 ? (
            <EmptyState
              icon={Users}
              title={search ? 'No matching customers' : 'No customers yet'}
              description={search ? 'Try another name, email, or phone number.' : 'Customers appear here after they reserve a table.'}
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {customers.map((customer) => (
                  <article key={customer._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                          {customer.name?.trim()?.[0]?.toUpperCase() || 'G'}
                        </div>
                        <div className="min-w-0">
                          <h2 className="truncate font-bold text-slate-900">{customer.name || 'Guest'}</h2>
                          <p className="text-xs text-slate-500">
                            {customer.isActive ? 'Customer account active' : 'Customer account inactive'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                        {customer.totalBookings} {customer.totalBookings === 1 ? 'booking' : 'bookings'}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-sm text-slate-600">
                      {customer.email ? (
                        <a href={`mailto:${customer.email}`} className="flex min-w-0 items-center gap-2 hover:text-brand-700">
                          <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="truncate">{customer.email}</span>
                        </a>
                      ) : (
                        <p className="flex items-center gap-2 text-slate-400"><Mail className="h-4 w-4" />No email provided</p>
                      )}
                      {customer.phone ? (
                        <a href={`tel:${customer.phone}`} className="flex items-center gap-2 hover:text-brand-700">
                          <Phone className="h-4 w-4 shrink-0 text-slate-400" />{customer.phone}
                        </a>
                      ) : (
                        <p className="flex items-center gap-2 text-slate-400"><Phone className="h-4 w-4" />No phone provided</p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Latest reservation {customer.lastBookingAt ? new Date(customer.lastBookingAt).toLocaleDateString() : '—'}
                      </span>
                      {customer.upcomingBookings > 0 && (
                        <span>{customer.upcomingBookings} upcoming</span>
                      )}
                    </div>

                    <Link
                      to={`/owner/bookings?search=${encodeURIComponent(customer.name || customer.email || '')}`}
                      className="mt-4 inline-flex w-full items-center justify-center rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                    >
                      View reservations
                    </Link>
                  </article>
                ))}
              </div>
              <Pagination meta={meta} onPageChange={setPage} />
            </>
          )}
        </>
      )}
    </div>
  );
}
