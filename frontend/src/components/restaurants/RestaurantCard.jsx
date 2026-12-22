import { Link } from 'react-router-dom';
import { Clock, MapPin, UtensilsCrossed } from 'lucide-react';
import { formatTime12h, resolveAssetUrl } from '../../utils/formatters.js';

export function RestaurantCard({ restaurant }) {
  const coverImage = restaurant.images?.[0] ? resolveAssetUrl(restaurant.images[0]) : null;

  return (
    <Link
      to={`/restaurants/${restaurant.slug || restaurant._id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
        {coverImage ? (
          <img
            src={coverImage}
            alt={restaurant.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-brand-50 to-slate-100 text-brand-500">
            <UtensilsCrossed className="h-12 w-12 opacity-60" />
          </div>
        )}
        <span className="absolute top-3 right-3 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-xs backdrop-blur-xs">
          {restaurant.priceRange}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {restaurant.cuisineTypes?.slice(0, 3).map((cuisine) => (
            <span
              key={cuisine}
              className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700"
            >
              {cuisine}
            </span>
          ))}
        </div>

        <h3 className="text-lg font-bold text-slate-900 group-hover:text-brand-600 transition">
          {restaurant.name}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600 flex-1">
          {restaurant.description}
        </p>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            {restaurant.address?.city}, {restaurant.address?.state}
          </span>
          <span className="inline-flex items-center gap-1 shrink-0">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {formatTime12h(restaurant.openingTime)} – {formatTime12h(restaurant.closingTime)}
          </span>
        </div>
      </div>
    </Link>
  );
}
