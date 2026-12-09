import { NavLink } from 'react-router-dom';
import { useApp } from '../state/AppState';
import { Bookmark, Compass, Home, Search, Tv } from './Icons';

const ITEMS = [
  { to: '/', label: 'Home', Icon: Home, end: true },
  { to: '/movies', label: 'Explore', Icon: Compass, end: false },
  { to: '/tv', label: 'TV Series', Icon: Tv, end: false },
  { to: '/search', label: 'Search', Icon: Search, end: false },
  { to: '/wishlist', label: 'My List', Icon: Bookmark, end: false },
];

export function BottomNav() {
  const { wishlist } = useApp();
  const savedCount = wishlist.length;
  const badge = savedCount > 9 ? '9+' : String(savedCount);

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
      {ITEMS.map(({ to, label, Icon, end }) => {
        const showsBadge = to === '/wishlist' && savedCount > 0;
        return (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}
          >
            <span className="bottom-nav-icon-wrap">
              <Icon size={22} className="bottom-nav-icon" />
              {showsBadge && (
                <span className="bottom-nav-badge" aria-hidden="true">
                  {badge}
                </span>
              )}
            </span>
            <span className="bottom-nav-label">{label}</span>
            {showsBadge && <span className="sr-only">({savedCount} saved)</span>}
          </NavLink>
        );
      })}
    </nav>
  );
}
