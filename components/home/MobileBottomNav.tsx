'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ChevronRight,
  FileText,
  Home,
  LogOut,
  Menu,
  UserRound,
  X,
} from 'lucide-react';
import { SITE_NAV_LINKS } from '@/lib/site-navigation';
import { useAuth } from '@/lib/auth-context';

const PRIMARY_ITEMS = [{ name: 'হোম', href: '/', icon: Home }];

/**
 * Routes that own the whole screen and should not carry site navigation —
 * the admin console and the auth screens. Everything else keeps the bar.
 */
const BARE_ROUTES = ['/admin', '/login', '/register', '/forgot-password', '/onboarding', '/welcome', '/design-system'];

function isBareRoute(pathname: string): boolean {
  return BARE_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

/**
 * Fixed mobile bottom navigation.
 *
 * Four slots: হোম, the navigation drawer, পোস্ট, and প্রোফাইল.
 *
 * Mounted once from the root layout, so it survives client-side navigation.
 * Root body padding reserves its height on mobile.
 */
export default function MobileBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading: authLoading, logout } = useAuth();
  const [sheet, setSheet] = useState<{ type: 'menu'; path: string } | null>(null);
  const [serviceRequestSuccess, setServiceRequestSuccess] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    document.body.dataset.mobileBottomNav = isBareRoute(pathname) ? 'false' : 'true';
  }, [pathname]);

  useEffect(() => {
    const handleServiceRequestSuccess = (event: Event) => {
      const active = (event as CustomEvent<boolean>).detail;
      setServiceRequestSuccess(active);
      document.body.dataset.mobileBottomNav = active ? 'false' : isBareRoute(window.location.pathname) ? 'false' : 'true';
    };
    window.addEventListener('mms:service-request-success', handleServiceRequestSuccess);
    window.addEventListener('mms:submission-confirmation', handleServiceRequestSuccess);
    return () => {
      window.removeEventListener('mms:service-request-success', handleServiceRequestSuccess);
      window.removeEventListener('mms:submission-confirmation', handleServiceRequestSuccess);
    };
  }, []);

  /*
    The open sheet remembers the route it was opened on. A navigation changes
    the pathname, which makes the sheet false without a second render pass —
    no effect needed to reset state after the route has already changed.
  */
  const menuOpen = sheet?.type === 'menu' && sheet.path === pathname;
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheet(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    if (href === '/profile') {
      return pathname.startsWith('/profile') || pathname.startsWith('/dashboard');
    }
    return pathname.startsWith(href);
  };

  const postSectionActive =
    pathname.startsWith('/jobs') ||
    pathname.startsWith('/buy-sell') ||
    pathname.startsWith('/posts');

  const openMenu = () => {
    setSheet({ type: 'menu', path: pathname });
  };

  const handleLogout = async () => {
    setLogoutError('');
    setLoggingOut(true);
    try {
      await logout();
      setSheet(null);
      router.replace('/');
      router.refresh();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'লগআউট করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setLoggingOut(false);
    }
  };

  if (isBareRoute(pathname) || serviceRequestSuccess) return null;

  return (
    <>
      {/* Full navigation drawer — unchanged behaviour. */}
      <div
        aria-hidden={!menuOpen}
        onClick={() => setSheet(null)}
        className={`fixed inset-0 z-[60] bg-brand-950/20 transition-opacity duration-300 lg:hidden ${
          menuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <section
          id="mobile-menu"
          role="dialog"
          aria-modal={menuOpen ? true : undefined}
          aria-hidden={!menuOpen}
          aria-label="মোবাইল নেভিগেশন"
          inert={!menuOpen}
          onClick={(event) => event.stopPropagation()}
          className={`absolute inset-x-0 bottom-0 flex max-h-[min(82dvh,44rem)] flex-col rounded-t-3xl border-t border-brand-100 bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 shadow-2xl transition-transform duration-300 ease-out sm:left-1/2 sm:right-auto sm:w-[calc(100%-3rem)] sm:max-w-lg sm:-translate-x-1/2 ${
            menuOpen ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <div className="mb-3 flex shrink-0 items-center justify-between border-b border-brand-100 pb-3">
            <h2 className="text-base font-extrabold text-ink-900">মেনু</h2>
            <button
              type="button"
              onClick={() => setSheet(null)}
              aria-label="মেনু বন্ধ করুন"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-ink-600 hover:bg-mist-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <nav aria-label="প্রধান নেভিগেশন" className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain">
            {SITE_NAV_LINKS.filter((item) => !item.desktopOnly && item.href !== '/services').map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSheet(null)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-12 items-center justify-between rounded-xl px-3 text-sm font-semibold ${
                    active ? 'bg-brand-50 text-ink-900' : 'text-ink-700 hover:bg-mist-50'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className={`h-5 w-5 ${active ? 'text-ink-700' : 'text-ink-500'}`} />
                    {item.name}
                  </span>
                  <ChevronRight className="h-4 w-4 text-ink-400" aria-hidden="true" />
                </Link>
              );
            })}
          </nav>
          {!authLoading && user && (
              <div className="mt-3 shrink-0 border-t border-brand-100 pt-3">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={loggingOut}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 text-sm font-bold text-rose-800 transition-colors hover:bg-rose-100 disabled:cursor-wait disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {loggingOut ? 'লগআউট হচ্ছে…' : 'লগআউট'}
                </button>
                {logoutError && <p role="alert" className="mt-2 text-center text-xs font-semibold text-rose-700">{logoutError}</p>}
              </div>
          )}
        </section>
      </div>

      <nav
        id="mobile-bottom-navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-brand-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label="মোবাইল মেনু"
      >
        <div className="grid grid-cols-4">
          {PRIMARY_ITEMS.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 border-b-2 px-1 py-1.5 transition-colors ${
                  active ? 'border-brand-700 text-brand-700' : 'border-transparent text-ink-400 hover:text-ink-700'
                }`}
              >
                <Icon className={`h-6 w-6 ${active ? 'text-brand-700' : ''}`} strokeWidth={2.25} />
                <span className="text-[10px] font-semibold">{item.name}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => (menuOpen ? setSheet(null) : openMenu())}
            aria-label={menuOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            className={`flex min-h-14 flex-col items-center justify-center gap-1 border-b-2 px-1 py-1.5 ${
              menuOpen ? 'border-brand-700 text-brand-700' : 'border-transparent text-ink-500'
            }`}
          >
            {menuOpen ? <X className="h-6 w-6" strokeWidth={2.25} /> : <Menu className="h-6 w-6" strokeWidth={2.25} />}
            <span className="text-[10px] font-semibold">মেনু</span>
          </button>

          <Link
            href="/posts"
            aria-label="পোস্ট"
            aria-current={postSectionActive ? 'page' : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 border-b-2 px-1 py-1.5 transition-colors ${
              postSectionActive
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-ink-400 hover:text-ink-700'
            }`}
          >
            <FileText className={`h-6 w-6 ${postSectionActive ? 'text-brand-700' : ''}`} strokeWidth={2.25} />
            <span className="text-[10px] font-semibold">পোস্ট</span>
          </Link>

          <Link
            href="/dashboard"
            aria-label="আমার প্রোফাইল"
            aria-current={isActive('/profile') ? 'page' : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 border-b-2 px-1 py-1.5 transition-colors ${
              isActive('/profile')
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-ink-400 hover:text-ink-700'
            }`}
          >
            <UserRound className={`h-6 w-6 ${isActive('/profile') ? 'text-brand-700' : ''}`} strokeWidth={2.25} />
            <span className="text-[10px] font-semibold">প্রোফাইল</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
