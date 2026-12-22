import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarCheck2, Clock, MapPin, Search, ShieldCheck } from 'lucide-react';
import { restaurantApi } from '../../api/restaurant.api.js';
import { EmptyState } from '../../components/common/EmptyState.jsx';
import { PageLoader } from '../../components/common/Spinner.jsx';
import { RestaurantCard } from '../../components/restaurants/RestaurantCard.jsx';
import { POPULAR_CUISINES } from '../../utils/constants.js';

export function HomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [featured, setFeatured] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    restaurantApi
      .listPublic({ limit: 6 })
      .then((res) => setFeatured(res.data.restaurants || []))
      .catch(() => setFeatured([]))
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (location.trim()) params.set('location', location.trim());
    navigate(`/restaurants?${params.toString()}`);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-slate-900 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(234,88,12,0.28),transparent_55%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full bg-brand-500/20 px-3 py-1 text-xs font-semibold text-brand-200 ring-1 ring-inset ring-brand-400/30">
              Real-Time Table Availability
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
              Reserve the perfect table, right when you want it.
            </h1>
            <p className="mt-4 text-lg text-slate-300">
              Discover top dining venues, compare indoor, window-side, and patio seating in real
              time, and get instant reservation updates.
            </p>
          </div>

          <form
            onSubmit={handleSearch}
            className="mt-8 grid grid-cols-1 gap-3 rounded-2xl bg-white p-3 text-slate-900 shadow-xl sm:grid-cols-12 max-w-4xl"
          >
            <div className="sm:col-span-5 flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
              <Search className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Restaurant name or cuisine..."
                className="w-full text-sm focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4 flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5">
              <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="City or state..."
                className="w-full text-sm focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="sm:col-span-3 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 transition"
            >
              Find Tables
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400 mr-1">Popular cuisines:</span>
            {POPULAR_CUISINES.slice(0, 6).map((cuisine) => (
              <Link
                key={cuisine}
                to={`/restaurants?cuisine=${encodeURIComponent(cuisine)}`}
                className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-slate-200 hover:bg-white/20 transition"
              >
                {cuisine}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <Clock className="h-6 w-6 text-brand-600" />
            <h3 className="mt-3 text-base font-bold text-slate-900">Live Slot Verification</h3>
            <p className="mt-1 text-sm text-slate-600">
              Availability updates automatically against each venue&apos;s operating hours and
              current bookings.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <CalendarCheck2 className="h-6 w-6 text-brand-600" />
            <h3 className="mt-3 text-base font-bold text-slate-900">Pick Your Exact Table</h3>
            <p className="mt-1 text-sm text-slate-600">
              Choose between indoor, outdoor patio, or window-side tables sized for your party.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <ShieldCheck className="h-6 w-6 text-brand-600" />
            <h3 className="mt-3 text-base font-bold text-slate-900">Concurrency-Safe Booking</h3>
            <p className="mt-1 text-sm text-slate-600">
              Transactional reservation locking guarantees your table is exclusively yours once
              booked.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Restaurants */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Featured Restaurants</h2>
            <p className="text-sm text-slate-600">Explore active dining venues on TableEase</p>
          </div>
          <Link
            to="/restaurants"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <PageLoader label="Loading restaurants..." />
        ) : featured.length === 0 ? (
          <EmptyState
            title="No restaurants listed yet"
            description="Restaurant owners can register and publish their venues in minutes."
            action={
              <Link
                to="/register"
                className="inline-flex items-center rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                List Your Restaurant
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((restaurant) => (
              <RestaurantCard key={restaurant._id} restaurant={restaurant} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
