import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, MapPin, Search, X } from 'lucide-react';
import { restaurantApi } from '../../api/restaurant.api.js';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { Pagination } from '../../components/common/Pagination.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { RestaurantCard } from '../../components/restaurants/RestaurantCard.jsx';
import { POPULAR_CUISINES, PRICE_RANGES } from '../../utils/constants.js';
import { getErrorMessage } from '../../utils/formatters.js';

export function RestaurantsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [cuisine, setCuisine] = useState(searchParams.get('cuisine') || '');
  const [location, setLocation] = useState(searchParams.get('location') || '');
  const [priceRange, setPriceRange] = useState(searchParams.get('priceRange') || '');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [restaurants, setRestaurants] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchRestaurants = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 9 };
      if (search.trim()) params.search = search.trim();
      if (cuisine.trim()) params.cuisine = cuisine.trim();
      if (location.trim()) params.location = location.trim();
      if (priceRange) params.priceRange = priceRange;

      const res = await restaurantApi.listPublic(params);
      setRestaurants(res.data.restaurants || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load restaurants'));
    } finally {
      setLoading(false);
    }
  }, [page, search, cuisine, location, priceRange]);

  useEffect(() => {
    const next = {};
    if (search.trim()) next.search = search.trim();
    if (cuisine.trim()) next.cuisine = cuisine.trim();
    if (location.trim()) next.location = location.trim();
    if (priceRange) next.priceRange = priceRange;
    if (page > 1) next.page = String(page);
    setSearchParams(next, { replace: true });
    fetchRestaurants();
  }, [search, cuisine, location, priceRange, page, setSearchParams, fetchRestaurants]);

  const clearFilters = () => {
    setSearch('');
    setCuisine('');
    setLocation('');
    setPriceRange('');
    setPage(1);
  };

  const hasFilters = Boolean(search || cuisine || location || priceRange);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Discover Restaurants</h1>
        <p className="mt-1 text-sm text-slate-600">
          Filter by cuisine, location, or price tier and check real-time table availability.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-4 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, dish, description..."
              className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 relative">
            <MapPin className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setPage(1);
              }}
              placeholder="City or state"
              className="w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={cuisine}
              onChange={(e) => {
                setCuisine(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white focus:border-brand-500 focus:outline-none"
            >
              <option value="">All Cuisines</option>
              {POPULAR_CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            {PRICE_RANGES.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  setPriceRange((prev) => (prev === tier ? '' : tier));
                  setPage(1);
                }}
                className={`flex-1 rounded-xl border py-2 text-xs font-bold transition ${
                  priceRange === tier
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        {hasFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Filter className="h-3.5 w-3.5" />
              <span>Active filters applied</span>
            </div>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <X className="h-3.5 w-3.5" />
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <PageLoader label="Searching restaurants..." />
      ) : restaurants.length === 0 ? (
        <EmptyState
          title="No matching restaurants found"
          description="Try broadening your search, choosing another city, or clearing filters."
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Reset Filters
              </button>
            ) : null
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((restaurant) => (
              <RestaurantCard key={restaurant._id} restaurant={restaurant} />
            ))}
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
