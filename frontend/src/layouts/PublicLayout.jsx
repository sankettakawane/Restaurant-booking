import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { CalendarDays, LayoutDashboard, LogOut, ShieldCheck, User, Utensils } from 'lucide-react';
import { NotificationBell } from '../components/notifications/NotificationBell.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../utils/constants.js';

export function PublicLayout() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const dashboardLink =
    user?.role === ROLES.OWNER
      ? { to: '/owner', label: 'Owner Dashboard', icon: LayoutDashboard }
      : user?.role === ROLES.SUPER_ADMIN
      ? { to: '/admin', label: 'Admin Portal', icon: ShieldCheck }
      : { to: '/dashboard', label: 'My Reservations', icon: CalendarDays };

  const DashboardIcon = dashboardLink.icon;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-xs">
                <Utensils className="h-5 w-5" />
              </div>
              <span className="text-xl font-bold tracking-tight text-slate-900">
                Table<span className="text-brand-600">Ease</span>
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavLink
                to="/restaurants"
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-brand-50 text-brand-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                Discover Restaurants
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {isAuthenticated ? (
              <>
                <Link
                  to={dashboardLink.to}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  <DashboardIcon className="h-4 w-4 text-brand-600" />
                  <span className="hidden sm:inline">{dashboardLink.label}</span>
                </Link>

                <NotificationBell />

                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                  title="Profile Settings"
                >
                  <User className="h-4 w-4 text-slate-500" />
                  <span className="hidden sm:inline max-w-[120px] truncate">{user.name}</span>
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 transition"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-brand-700 transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-0 flex-1">
        <Outlet />
      </main>

      <footer className="static relative z-10 mt-auto shrink-0 border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-x-6 gap-y-9 md:grid-cols-4">
            <div className="col-span-2 md:col-span-1">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <Utensils className="h-5 w-5" />
                </span>
                <span className="text-xl font-bold tracking-tight text-slate-900">
                  Table<span className="text-brand-600">Ease</span>
                </span>
              </Link>
              <p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">
                Find a table, discover local restaurants, and make every meal easier.
              </p>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-900">Explore</h2>
              <ul className="mt-4 space-y-3 text-sm text-slate-600">
                <li><Link to="/restaurants" className="hover:text-brand-700">Browse restaurants</Link></li>
                <li><Link to="/restaurants" className="hover:text-brand-700">Find a table</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-900">For restaurants</h2>
              <ul className="mt-4 space-y-3 text-sm text-slate-600">
                <li><Link to="/register" className="hover:text-brand-700">Partner with TableEase</Link></li>
                <li><Link to="/login" className="hover:text-brand-700">Owner sign in</Link></li>
              </ul>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-slate-900">Your account</h2>
              <ul className="mt-4 space-y-3 text-sm text-slate-600">
                <li><Link to="/login" className="hover:text-brand-700">Sign in</Link></li>
                <li><Link to="/register" className="hover:text-brand-700">Create an account</Link></li>
                <li><Link to="/forgot-password" className="hover:text-brand-700">Reset password</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-9 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-500">
            © {new Date().getFullYear()} TableEase. Restaurant reservations made simple.
          </div>
        </div>
      </footer>
    </div>
  );
}
