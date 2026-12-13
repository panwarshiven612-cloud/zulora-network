'use client';

import React from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import ProfileFrameAvatar from '@/components/ProfileFrameAvatar';
import { useAuth } from '@/context/AuthContext';
import {
  formatFirebaseError,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/firebase';

export default function NotificationsPage() {
  const { user, notifications, unreadNotificationsCount, loginWithGoogle, showToast } = useAuth();

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead(notifications);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleMarkRead = (id: string) => {
    markNotificationRead(id).catch((err) => showToast(formatFirebaseError(err), 'error'));
  };

  if (!user) {
    return (
      <div className="card stack-sm" style={{ textAlign: 'center', padding: 40 }}>
        <Bell size={32} style={{ margin: '0 auto', color: 'var(--azure-600)' }} />
        <h1>Notifications</h1>
        <p className="muted">Sign in with Google to see real-time network and listing alerts.</p>
        <div>
          <button type="button" className="btn btn-primary" onClick={loginWithGoogle}>
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="card row-between wrap">
        <div>
          <h1 style={{ fontSize: '1.35rem' }}>Notifications</h1>
          <p className="muted">
            Connection invitations, followers, post engagement, listing inquiries, and chat alerts.
          </p>
        </div>

        {unreadNotificationsCount > 0 ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleMarkAllRead}
          >
            <CheckCheck size={15} /> Mark All Read ({unreadNotificationsCount})
          </button>
        ) : null}
      </div>

      {notifications.length === 0 ? (
        <div className="card muted" style={{ textAlign: 'center', padding: 36 }}>
          You&apos;re all caught up! Activity on your profile, feed, and listings will appear here.
        </div>
      ) : (
        <div className="stack-sm">
          {notifications.map((n) => (
            <Link
              key={n.id}
              href={n.linkHref || '/'}
              onClick={() => !n.read && handleMarkRead(n.id)}
              className="card row-between"
              style={{
                textDecoration: 'none',
                color: 'inherit',
                background: n.read ? 'var(--bg-surface)' : 'var(--azure-50)',
                borderColor: n.read ? 'var(--border)' : 'var(--azure-200)',
              }}
            >
              <div className="row">
                <ProfileFrameAvatar
                  src={n.actorAvatar}
                  name={n.actorName}
                  size={44}
                  showBadge={false}
                />
                <div>
                  <div style={{ fontWeight: n.read ? 500 : 700, fontSize: '0.94rem' }}>
                    {n.title}
                  </div>
                  {n.body ? (
                    <div className="muted" style={{ marginTop: 2 }}>
                      {n.body}
                    </div>
                  ) : null}
                </div>
              </div>
              {!n.read ? <span className="chip chip-azure">New</span> : null}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
