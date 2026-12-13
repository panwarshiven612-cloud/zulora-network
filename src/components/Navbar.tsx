'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Briefcase,
  Home,
  LogIn,
  MessageSquare,
  Search,
  Settings,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import ProfileFrameAvatar from './ProfileFrameAvatar';

export default function Navbar() {
  const pathname = usePathname();
  const {
    user,
    profile,
    loginWithGoogle,
    connections,
    unreadNotificationsCount,
    unreadChatsCount,
    globalSearch,
    setGlobalSearch,
  } = useAuth();

  const pendingInvites = connections.incoming.length;
  const profileHref = profile?.handle ? `/u/${profile.handle}` : '/settings';

  const navItems = [
    { href: '/', label: 'Home', icon: Home, badge: 0 },
    { href: '/network', label: 'Network', icon: Users, badge: pendingInvites },
    { href: '/listings', label: 'Listings', icon: Briefcase, badge: 0 },
    { href: '/chat', label: 'Chat', icon: MessageSquare, badge: unreadChatsCount },
    { href: '/notifications', label: 'Alerts', icon: Bell, badge: unreadNotificationsCount },
  ];

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  return (
    <>
      <header className="top-navbar">
        <div className="top-navbar-inner">
          <Link href="/" className="brand-link">
            <span className="brand-mark" aria-hidden="true">
              Z
            </span>
            <div>
              <div className="brand-title">Zulora</div>
              <div className="brand-sub">Network</div>
            </div>
          </Link>

          <div className="nav-search">
            <Search size={16} className="nav-search-icon" />
            <input
              type="search"
              className="nav-search-input"
              placeholder="Search people, @handles, skills, listings..."
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              aria-label="Global search"
            />
          </div>

          <nav className="nav-links" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-item ${isActive(item.href) ? 'active' : ''}`}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                  {item.badge > 0 ? <span className="nav-badge">{item.badge}</span> : null}
                </Link>
              );
            })}
          </nav>

          <div className="nav-actions">
            {user ? (
              <>
                <Link
                  href="/settings"
                  className="icon-btn"
                  aria-label="Settings & SEO"
                  title="Settings & SEO"
                >
                  <Settings size={18} />
                </Link>
                <Link href={profileHref} aria-label="My public profile" title="View my profile">
                  <ProfileFrameAvatar
                    src={profile?.avatarUrl}
                    name={profile?.displayName || user.displayName || 'Z'}
                    frameMode={profile?.frameMode || 'original'}
                    size={36}
                    showBadge={false}
                  />
                </Link>
              </>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={loginWithGoogle}>
                <LogIn size={15} /> Continue with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {[
          { href: '/', label: 'Home', icon: Home, badge: 0 },
          { href: '/network', label: 'Network', icon: Users, badge: pendingInvites },
          { href: '/listings', label: 'Listings', icon: Briefcase, badge: 0 },
          { href: '/chat', label: 'Chat', icon: MessageSquare, badge: unreadChatsCount },
          {
            href: user ? profileHref : '/settings',
            label: user ? 'Profile' : 'Sign In',
            icon: user ? User : Settings,
            badge: unreadNotificationsCount,
          },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href) ||
                (item.label === 'Profile' && pathname.startsWith('/u/'));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`bottom-nav-link ${active ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
              {item.badge > 0 ? <span className="bottom-nav-badge">{item.badge}</span> : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
