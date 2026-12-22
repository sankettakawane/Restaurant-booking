import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Navigation,
  Phone,
  Star,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { bookingApi } from '../../api/booking.api.js';
import { restaurantApi } from '../../api/restaurant.api.js';
import { TableTypeBadge } from '../../components/common/Badge.jsx';
import { PageLoader, Spinner } from '../../components/common/Spinner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { ROLES } from '../../utils/constants.js';
import {
  formatDateReadable,
  formatOperatingDays,
  formatTime12h,
  getErrorMessage,
  getTodayInputDate,
  resolveAssetUrl,
} from '../../utils/formatters.js';

export function RestaurantDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const { refreshNotifications } = useNotifications();

  const [restaurant, setRestaurant] = useState(null);
  const [imageViewer, setImageViewer] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');
  const [activeMenuCategory, setActiveMenuCategory] = useState(null);
  const [seatingSummary, setSeatingSummary] = useState([]);
  const [similarRestaurants, setSimilarRestaurants] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewSummary, setReviewSummary] = useState({ averageRating: 0, count: 0 });
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Booking flow state
  const [bookingDate, setBookingDate] = useState(getTodayInputDate);
  const [guests, setGuests] = useState(2);
  const [availability, setAvailability] = useState(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availError, setAvailError] = useState('');

  const [selectedSlot, setSelectedSlot] = useState(null);
  const [selectedTableId, setSelectedTableId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    restaurantApi
      .getPublicDetail(id)
      .then((res) => {
        setRestaurant(res.data.restaurant);
        setSeatingSummary(res.data.seatingSummary || []);
        setSimilarRestaurants(res.data.similarRestaurants || []);
      })
      .catch((err) => setLoadError(getErrorMessage(err, 'Restaurant not found')))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!restaurant?._id) return;
    restaurantApi
      .listReviews(restaurant._id, { limit: 50 })
      .then((res) => {
        setReviews(res.data.reviews || []);
        setReviewSummary(res.data.summary || { averageRating: 0, count: 0 });
      })
      .catch(() => {});
  }, [restaurant?._id]);

  useEffect(() => {
    if (!restaurant?._id || !bookingDate || !guests) return;

    setAvailLoading(true);
    setAvailError('');
    setSelectedSlot(null);
    setSelectedTableId('');
    setBookingError('');

    restaurantApi
      .getAvailability(restaurant._id, { date: bookingDate, guests })
      .then((res) => setAvailability(res.data))
      .catch((err) => {
        setAvailability(null);
        setAvailError(getErrorMessage(err, 'Could not load availability'));
      })
      .finally(() => setAvailLoading(false));
  }, [restaurant?._id, bookingDate, guests]);

  const selectedTable = useMemo(() => {
    if (!selectedSlot || !selectedTableId) return null;
    return selectedSlot.availableTables.find((t) => t._id === selectedTableId) || null;
  }, [selectedSlot, selectedTableId]);

  const menuCategories = useMemo(() => {
    if (!restaurant) return [];
    const pages = restaurant.menuPages?.length
      ? restaurant.menuPages
      : (restaurant.menuImages || []).map((imagePath) => ({ imagePath, category: 'Menu' }));
    const grouped = new Map();
    for (const page of pages) {
      const category = page.category || 'Menu';
      if (!grouped.has(category)) grouped.set(category, []);
      grouped.get(category).push(page);
    }
    return Array.from(grouped, ([name, categoryPages]) => ({ name, pages: categoryPages }));
  }, [restaurant]);

  const openImageViewer = (images, index, title) => {
    if (!images?.length) return;
    setImageViewer({ images, index, title });
  };

  const moveImageViewer = (direction) => {
    setImageViewer((current) => {
      if (!current) return null;
      const length = current.images.length;
      return { ...current, index: (current.index + direction + length) % length };
    });
  };

  useEffect(() => {
    if (!imageViewer) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setImageViewer(null);
      if (event.key === 'ArrowLeft') moveImageViewer(-1);
      if (event.key === 'ArrowRight') moveImageViewer(1);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [imageViewer]);

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (!selectedSlot || !selectedTableId) return;

    setBookingError('');
    setSubmitting(true);
    try {
      const res = await bookingApi.create({
        restaurantId: restaurant._id,
        tableId: selectedTableId,
        bookingDate,
        startTime: selectedSlot.startTime,
        guests: Number(guests),
        specialRequests,
      });

      await refreshNotifications();
      showToast({
        type: 'success',
        title: 'Reservation Confirmed',
        message: `Confirmation code ${res.data.booking.bookingCode}`,
      });
      navigate(`/bookings/confirmation/${res.data.booking._id}`, {
        state: { booking: res.data.booking },
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Failed to confirm reservation');
      setBookingError(msg);
      showToast({ type: 'error', title: 'Table Unavailable', message: msg });
      // Re-fetch real-time availability if conflict occurred
      restaurantApi
        .getAvailability(restaurant._id, { date: bookingDate, guests })
        .then((res) => setAvailability(res.data))
        .catch(() => {});
      setSelectedSlot(null);
      setSelectedTableId('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (user?.role !== ROLES.CUSTOMER) {
      showToast({ type: 'error', title: 'Customer account required', message: 'Sign in as a customer to write a review.' });
      return;
    }

    setReviewSubmitting(true);
    try {
      const res = await restaurantApi.createReview(restaurant._id, {
        rating: reviewRating,
        comment: reviewComment,
      });
      setReviews((previous) => [res.data.review, ...previous]);
      setReviewSummary((previous) => ({
        count: previous.count + 1,
        averageRating:
          (previous.averageRating * previous.count + res.data.review.rating) / (previous.count + 1),
      }));
      setReviewComment('');
      showToast({ type: 'success', title: 'Review posted' });
    } catch (err) {
      showToast({ type: 'error', title: 'Could not post review', message: getErrorMessage(err) });
    } finally {
      setReviewSubmitting(false);
    }
  };

  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    [
      restaurant?.name,
      restaurant?.address?.street,
      restaurant?.address?.city,
      restaurant?.address?.state,
      restaurant?.address?.postalCode,
    ]
      .filter(Boolean)
      .join(', ')
  )}`;

  if (loading) return <PageLoader label="Loading restaurant details..." />;

  if (loadError || !restaurant) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Restaurant Unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">{loadError}</p>
        <Link
          to="/restaurants"
          className="mt-6 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Browse Restaurants
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                {restaurant.priceRange}
              </span>
              {restaurant.cuisineTypes?.map((cuisine) => (
                <span
                  key={cuisine}
                  className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700"
                >
                  {cuisine}
                </span>
              ))}
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {restaurant.name}
            </h1>
            <p className="mt-2 flex items-start gap-2 text-sm text-slate-600">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <span>
                {[restaurant.address?.street, restaurant.address?.city, restaurant.address?.state, restaurant.address?.postalCode]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-brand-600" />
                {formatTime12h(restaurant.openingTime)} – {formatTime12h(restaurant.closingTime)}
              </span>
              {reviewSummary.count > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {reviewSummary.averageRating.toFixed(1)} ({reviewSummary.count} reviews)
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-brand-300 hover:bg-brand-50"
            >
              <Navigation className="h-4 w-4 text-brand-600" /> Directions
            </a>
            {restaurant.phone && (
              <a
                href={`tel:${restaurant.phone}`}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-700"
              >
                <Phone className="h-4 w-4" /> Call restaurant
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Gallery */}
      <div className="mb-8">
        {restaurant.images?.length > 0 ? (
          <div className="grid h-48 grid-cols-1 grid-rows-1 gap-3 overflow-hidden rounded-2xl sm:h-56 md:h-64 md:grid-cols-3">
            <button
              type="button"
              onClick={() => openImageViewer(
                restaurant.images.map((image, index) => ({
                  src: resolveAssetUrl(image),
                  alt: `${restaurant.name} photo ${index + 1}`,
                })),
                0,
                `${restaurant.name} photos`
              )}
              className="h-full min-h-0 overflow-hidden rounded-2xl bg-slate-100 text-left md:col-span-2"
              aria-label={`View ${restaurant.name} photos`}
            >
              <img
                src={resolveAssetUrl(restaurant.images[0])}
                alt={restaurant.name}
                className="block h-full w-full object-cover"
              />
            </button>
            <div className="hidden h-full min-h-0 grid-rows-2 gap-3 md:grid">
              {restaurant.images.slice(1, 3).map((img, index) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => openImageViewer(
                    restaurant.images.map((image, imageIndex) => ({
                      src: resolveAssetUrl(image),
                      alt: `${restaurant.name} photo ${imageIndex + 1}`,
                    })),
                    index + 1,
                    `${restaurant.name} photos`
                  )}
                  className="min-h-0 overflow-hidden rounded-2xl bg-slate-100 text-left"
                  aria-label={`View ${restaurant.name} photo ${index + 2}`}
                >
                  <img
                    src={resolveAssetUrl(img)}
                    alt={restaurant.name}
                    className="block h-full w-full object-cover"
                  />
                </button>
              ))}
              {restaurant.images.length === 1 && (
                <div className="row-span-2 flex items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <UtensilsCrossed className="h-10 w-10" />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-56 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-slate-100 text-brand-500">
            <UtensilsCrossed className="h-14 w-14 opacity-60" />
          </div>
        )}
      </div>

      <nav aria-label="Restaurant sections" className="sticky top-16 z-20 mb-8 flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/95 py-2 backdrop-blur-sm">
        {[
          ['overview', 'Overview'],
          ['reviews', `Reviews (${reviewSummary.count})`],
          ['photos', 'Photos'],
          ['menu', 'Menu'],
          ['book-table', 'Book a Table'],
        ].map(([target, label]) => (
          <button
            key={target}
            type="button"
            role="tab"
            aria-selected={activeTab === target}
            onClick={() => setActiveTab(target)}
            className={`shrink-0 border-b-2 px-4 py-2 text-sm font-semibold transition ${
              activeTab === target
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-600 hover:bg-white hover:text-brand-700'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className={activeTab === 'overview' ? 'grid grid-cols-1 gap-8 lg:grid-cols-12' : 'min-h-64'}>
        {/* Left: Restaurant Details */}
        {activeTab === 'overview' && <div id="overview" className="lg:col-span-7 space-y-6 scroll-mt-36">
          <div>
            <h2 className="text-xl font-bold text-slate-900">About {restaurant.name}</h2>
            <p className="mt-3 leading-relaxed text-slate-600">{restaurant.description}</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Venue Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
                <span>
                  {restaurant.address?.street}, {restaurant.address?.city},{' '}
                  {restaurant.address?.state} {restaurant.address?.postalCode}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 text-brand-600 shrink-0" />
                <span>{restaurant.phone}</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-800">
                    {formatTime12h(restaurant.openingTime)} – {formatTime12h(restaurant.closingTime)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Open: {formatOperatingDays(restaurant.operatingDays)} ({restaurant.timezone})
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Info className="h-4 w-4 text-brand-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-slate-800">
                    {restaurant.reservationDurationMinutes} min dining window
                  </p>
                  <p className="text-xs text-slate-500">
                    Free cancellation up to {restaurant.cancellationCutoffMinutes} min prior
                  </p>
                </div>
              </div>
            </div>

            {seatingSummary.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Available Seating Zones
                </p>
                <div className="flex flex-wrap gap-2">
                  {seatingSummary.map((zone) => (
                    <div
                      key={zone.tableType}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    >
                      <TableTypeBadge tableType={zone.tableType} />
                      <span className="text-slate-600">
                        {zone.count} table(s), up to {zone.maxCapacity} guests
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <a
              href={directionsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:border-brand-300 hover:bg-brand-50"
            >
              <Navigation className="h-4 w-4 text-brand-600" /> Get directions
            </a>
          </div>

        </div>}

        {activeTab === 'menu' && (
          <section id="menu" role="tabpanel" className="mx-auto w-full max-w-6xl rounded-2xl border border-slate-200 bg-white p-4 sm:p-7">
            {activeMenuCategory && (
              <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-slate-100 pb-4">
                <button
                  type="button"
                  onClick={() => setActiveMenuCategory(null)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                >
                  <span aria-hidden="true">←</span> All menu categories
                </button>
                <span className="hidden h-6 border-l border-slate-200 sm:block" />
                {menuCategories
                  .filter((category) => category.name !== activeMenuCategory)
                  .map((category) => (
                    <button
                      key={category.name}
                      type="button"
                      onClick={() => setActiveMenuCategory(category.name)}
                      className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {category.name}
                    </button>
                  ))}
              </div>
            )}
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
                  {activeMenuCategory || 'Browse the menu'}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-900">
                  {restaurant.name} {activeMenuCategory ? `${activeMenuCategory} Menu` : 'Menu'}
                </h2>
              </div>
              {menuCategories.length > 0 && !activeMenuCategory && (
                <span className="text-sm text-slate-500">
                  {menuCategories.length} {menuCategories.length === 1 ? 'category' : 'categories'}
                </span>
              )}
            </div>
            {restaurant.menu?.trim() && (
              <div className="mt-5 rounded-xl bg-slate-50 p-4 whitespace-pre-line text-sm leading-7 text-slate-700">{restaurant.menu}</div>
            )}
            {menuCategories.length > 0 && !activeMenuCategory && (
              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {menuCategories.map((category) => (
                  <button
                    key={category.name}
                    type="button"
                    onClick={() => setActiveMenuCategory(category.name)}
                    className="group text-left"
                  >
                    <div className="relative h-56 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 shadow-sm transition group-hover:-translate-y-0.5 group-hover:shadow-md">
                      <div className="absolute inset-x-7 top-2 h-3 rounded-t-lg border border-slate-200 bg-white" />
                      <div className="absolute inset-x-4 top-4 h-3 rounded-t-lg border border-slate-200 bg-white" />
                      <img
                        src={resolveAssetUrl(category.pages[0].imagePath)}
                        alt={`${category.name} menu cover`}
                        className="relative h-full w-full rounded-lg bg-white object-cover object-top"
                      />
                    </div>
                    <h3 className="mt-2 text-lg font-semibold text-slate-800 group-hover:text-brand-700">
                      {category.name}
                    </h3>
                    <p className="text-sm text-slate-500">
                      {category.pages.length} {category.pages.length === 1 ? 'page' : 'pages'}
                    </p>
                  </button>
                ))}
              </div>
            )}
            {activeMenuCategory && (
              <div className="mt-6 grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                {menuCategories
                  .find((category) => category.name === activeMenuCategory)
                  ?.pages.map((page, index, pages) => (
                    <button
                      key={`${page.imagePath}-${index}`}
                      type="button"
                      onClick={() => openImageViewer(
                        pages.map((menuPage, pageIndex) => ({
                          src: resolveAssetUrl(menuPage.imagePath),
                          alt: `${restaurant.name} ${activeMenuCategory} menu page ${pageIndex + 1}`,
                        })),
                        index,
                        `${restaurant.name} · ${activeMenuCategory} menu`
                      )}
                      className="group block w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      aria-label={`Open ${activeMenuCategory} menu page ${index + 1} full screen`}
                    >
                      <img
                        src={resolveAssetUrl(page.imagePath)}
                        alt={`${restaurant.name} ${activeMenuCategory} menu page ${index + 1}`}
                        className="mx-auto h-[65vh] min-h-80 max-h-[900px] w-full rounded-lg bg-white object-contain shadow-inner"
                      />
                      <span className="block px-2 py-2 text-center text-xs font-medium text-slate-500 group-hover:text-brand-700">
                        Page {index + 1} · Click to enlarge
                      </span>
                    </button>
                  ))}
              </div>
            )}
            {!restaurant.menu?.trim() && menuCategories.length === 0 && (
              <p className="mt-3 text-sm text-slate-500">The restaurant has not added its menu yet.</p>
            )}
          </section>
        )}

        {activeTab === 'photos' && (
          <section id="photos" role="tabpanel" className="w-full rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold text-slate-900">{restaurant.name} Photos</h2>
            {restaurant.images?.length ? (
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {restaurant.images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => openImageViewer(
                      restaurant.images.map((src, photoIndex) => ({
                        src: resolveAssetUrl(src),
                        alt: `${restaurant.name} photo ${photoIndex + 1}`,
                      })),
                      index,
                      `${restaurant.name} photos`
                    )}
                    className="group relative overflow-hidden rounded-xl text-left"
                    aria-label={`View ${restaurant.name} photo ${index + 1} full screen`}
                  >
                    <img
                      src={resolveAssetUrl(image)}
                      alt={`${restaurant.name} photo ${index + 1}`}
                      className="h-48 w-full rounded-xl object-cover transition group-hover:brightness-90"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">No photos have been added yet.</p>
            )}
          </section>
        )}

        {activeTab === 'reviews' && (
          <section id="reviews" role="tabpanel" className="mx-auto w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-2xl font-bold text-slate-900">{restaurant.name} Reviews</h2>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              {reviewSummary.count
                ? `${reviewSummary.averageRating.toFixed(1)} out of 5 · ${reviewSummary.count} review${reviewSummary.count === 1 ? '' : 's'}`
                : 'No reviews yet'}
            </p>

            <form onSubmit={handleReviewSubmit} className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4">
              <label className="block text-sm font-semibold text-slate-700" htmlFor="review-rating">
                Your rating
              </label>
              <select
                id="review-rating"
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? '' : 's'}</option>)}
              </select>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Share your experience (optional)"
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={reviewSubmitting}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {reviewSubmitting ? 'Posting...' : isAuthenticated ? 'Post review' : 'Sign in to review'}
              </button>
            </form>

            <div className="mt-5 divide-y divide-slate-100">
              {reviews.length ? reviews.map((review) => (
                <article key={review._id} className="py-4 first:pt-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold text-slate-900">{review.userId?.name || 'Customer'}</p>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold text-amber-600">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {review.rating}/5
                    </span>
                  </div>
                  {review.comment && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{review.comment}</p>}
                  <time className="mt-2 block text-xs text-slate-400">{new Date(review.createdAt).toLocaleDateString()}</time>
                </article>
              )) : <p className="py-4 text-sm text-slate-500">Be the first to review this restaurant.</p>}
            </div>
          </section>
        )}

        {/* Right: Real-Time Booking Widget */}
        {activeTab === 'book-table' && <div id="book-table" role="tabpanel" className="mx-auto w-full max-w-4xl scroll-mt-36">
          <form
            onSubmit={handleConfirmBooking}
            className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5"
          >
            <div>
              <h2 className="text-xl font-bold text-slate-900">Reserve a Table</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select date, party size, time slot, and your preferred table
              </p>
            </div>

            {/* Step 1 & 2: Date & Guests */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                  <Calendar className="h-3.5 w-3.5 text-brand-600" />
                  Date
                </label>
                <input
                  type="date"
                  min={getTodayInputDate()}
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                  <Users className="h-3.5 w-3.5 text-brand-600" />
                  Guests
                </label>
                <select
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Guest' : 'Guests'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 3: Available Time Slots */}
            <div>
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Available Time Slots ({formatDateReadable(bookingDate)})
              </p>

              {availLoading ? (
                <div className="flex items-center gap-2 py-6 justify-center text-sm text-slate-500">
                  <Spinner size="sm" />
                  Checking live availability...
                </div>
              ) : availError ? (
                <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{availError}</p>
              ) : !availability?.isOpen ? (
                <p className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
                  {availability?.reason || 'Restaurant is closed on this day.'}
                </p>
              ) : availability.slots.length === 0 ? (
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                  {availability.reason ||
                    'No available time slots remain for this date and party size.'}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                  {availability.slots.map((slot) => {
                    const active = selectedSlot?.startTime === slot.startTime;
                    return (
                      <button
                        key={slot.startTime}
                        type="button"
                        onClick={() => {
                          setSelectedSlot(slot);
                          setSelectedTableId(slot.availableTables[0]?._id || '');
                        }}
                        className={`rounded-xl border px-2.5 py-2 text-center transition ${
                          active
                            ? 'border-brand-600 bg-brand-600 text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-brand-400 hover:bg-brand-50'
                        }`}
                      >
                        <span className="block text-xs font-bold">
                          {formatTime12h(slot.startTime)}
                        </span>
                        <span
                          className={`block text-[10px] ${
                            active ? 'text-brand-100' : 'text-slate-400'
                          }`}
                        >
                          {slot.availableTables.length} left
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Step 4: Table Selection */}
            {selectedSlot && (
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Select a Table</p>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {selectedSlot.availableTables.map((table) => {
                    const isSelected = selectedTableId === table._id;
                    return (
                      <button
                        key={table._id}
                        type="button"
                        onClick={() => setSelectedTableId(table._id)}
                        className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                          isSelected
                            ? 'border-brand-600 bg-brand-50/70'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <CheckCircle2
                            className={`h-4 w-4 ${
                              isSelected ? 'text-brand-600' : 'text-slate-300'
                            }`}
                          />
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              Table {table.tableNumber}
                            </p>
                            <p className="text-xs text-slate-500">Up to {table.capacity} guests</p>
                          </div>
                        </div>
                        <TableTypeBadge tableType={table.tableType} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 5: Special Requests */}
            {selectedTable && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Special Requests (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Allergies, anniversary, high chair..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                />
              </div>
            )}

            {bookingError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {bookingError}
              </div>
            )}

            {isAuthenticated && user?.role !== ROLES.CUSTOMER ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                You are signed in as {user.role}. Please sign in with a Customer account to place a
                reservation.
              </div>
            ) : (
              <button
                type="submit"
                disabled={submitting || !selectedSlot || !selectedTableId}
                className="w-full rounded-xl bg-brand-600 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                {!isAuthenticated
                  ? 'Sign in to Complete Reservation'
                  : submitting
                  ? 'Confirming Reservation...'
                  : 'Confirm Reservation'}
              </button>
            )}
          </form>
        </div>}
      </div>

      {activeTab === 'overview' && similarRestaurants.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-2xl font-bold text-slate-900">More restaurants to explore</h2>
          <p className="mt-1 text-sm text-slate-500">Similar dining options nearby</p>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {similarRestaurants.map((item) => (
              <Link
                key={item._id}
                to={`/restaurants/${item.slug}`}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                {item.images?.[0] ? (
                  <img src={resolveAssetUrl(item.images[0])} alt={item.name} className="h-40 w-full object-cover" />
                ) : (
                  <div className="flex h-40 items-center justify-center bg-brand-50 text-brand-500"><UtensilsCrossed className="h-9 w-9" /></div>
                )}
                <div className="p-4">
                  <h3 className="font-bold text-slate-900">{item.name}</h3>
                  <p className="mt-1 line-clamp-1 text-xs text-slate-500">{item.cuisineTypes?.join(', ')}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.address?.city} · {item.priceRange}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {imageViewer && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-3 text-white sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={imageViewer.title}
          onClick={() => setImageViewer(null)}
        >
          <button
            type="button"
            onClick={() => setImageViewer(null)}
            className="absolute right-4 top-4 z-10 rounded-full p-3 text-white/90 transition hover:bg-white/10 hover:text-white sm:right-8 sm:top-6"
            aria-label="Close image viewer"
          >
            <X className="h-7 w-7" />
          </button>

          {imageViewer.images.length > 1 && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                moveImageViewer(-1);
              }}
              className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/30 p-2 text-white transition hover:bg-white/15 sm:left-6 sm:p-3"
              aria-label="Previous image"
            >
              <ChevronLeft className="h-8 w-8 sm:h-10 sm:w-10" />
            </button>
          )}

          <div
            className="flex h-full w-full max-w-6xl flex-col items-center justify-center gap-3 pt-10 sm:gap-4 sm:pt-8"
            onClick={(event) => event.stopPropagation()}
          >
            <img
              src={imageViewer.images[imageViewer.index].src}
              alt={imageViewer.images[imageViewer.index].alt}
              className="max-h-[calc(100vh-125px)] max-w-full select-none object-contain sm:max-h-[calc(100vh-150px)]"
              draggable="false"
            />
            <div className="flex w-full items-center justify-between gap-4 text-sm text-white/80">
              <p className="truncate">{imageViewer.title}</p>
              <span className="shrink-0 rounded bg-white/10 px-2 py-1 text-xs">
                {imageViewer.index + 1} of {imageViewer.images.length}
              </span>
            </div>
          </div>

          {imageViewer.images.length > 1 && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                moveImageViewer(1);
              }}
              className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/30 p-2 text-white transition hover:bg-white/15 sm:right-6 sm:p-3"
              aria-label="Next image"
            >
              <ChevronRight className="h-8 w-8 sm:h-10 sm:w-10" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
