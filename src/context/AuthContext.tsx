'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  consumeGoogleRedirectResult,
  ensureUserProfileOnLogin,
  formatFirebaseError,
  signInWithGoogle,
  signOutUser,
  subscribeToChatThreads,
  subscribeToConnections,
  subscribeToFollows,
  subscribeToNotifications,
  subscribeToProfile,
} from '@/lib/firebase';
import type {
  ChatThread,
  ConnectionRecord,
  FollowRecord,
  NotificationItem,
  UserProfile,
} from '@/types/zulora';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  authError: string;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  connections: {
    all: ConnectionRecord[];
    accepted: ConnectionRecord[];
    incoming: ConnectionRecord[];
    outgoing: ConnectionRecord[];
  };
  follows: {
    following: FollowRecord[];
    followers: FollowRecord[];
    followingIds: Set<string>;
    followerIds: Set<string>;
  };
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  chatThreads: ChatThread[];
  unreadChatsCount: number;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [connections, setConnections] = useState<AuthContextValue['connections']>({
    all: [],
    accepted: [],
    incoming: [],
    outgoing: [],
  });

  const [follows, setFollows] = useState<AuthContextValue['follows']>({
    following: [],
    followers: [],
    followingIds: new Set(),
    followerIds: new Set(),
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  useEffect(() => {
    consumeGoogleRedirectResult().catch(() => null);

    let unsubProfile: (() => void) | undefined;
    let unsubConnections: (() => void) | undefined;
    let unsubFollows: (() => void) | undefined;
    let unsubNotifs: (() => void) | undefined;
    let unsubChats: (() => void) | undefined;

    const clearSubscriptions = () => {
      unsubProfile?.();
      unsubConnections?.();
      unsubFollows?.();
      unsubNotifs?.();
      unsubChats?.();
    };

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      clearSubscriptions();
      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setConnections({ all: [], accepted: [], incoming: [], outgoing: [] });
        setFollows({
          following: [],
          followers: [],
          followingIds: new Set(),
          followerIds: new Set(),
        });
        setNotifications([]);
        setChatThreads([]);
        setLoading(false);
        return;
      }

      try {
        await ensureUserProfileOnLogin(firebaseUser);
      } catch (err) {
        setAuthError(formatFirebaseError(err));
      }

      unsubProfile = subscribeToProfile(
        firebaseUser.uid,
        (docProfile) => {
          setProfile(docProfile);
          setLoading(false);
        },
        (err) => {
          setAuthError(formatFirebaseError(err));
          setLoading(false);
        }
      );

      unsubConnections = subscribeToConnections(firebaseUser.uid, setConnections);
      unsubFollows = subscribeToFollows(firebaseUser.uid, setFollows);
      unsubNotifs = subscribeToNotifications(firebaseUser.uid, setNotifications);
      unsubChats = subscribeToChatThreads(firebaseUser.uid, setChatThreads);
    });

    return () => {
      clearSubscriptions();
      unsubAuth();
    };
  }, []);

  const loginWithGoogle = useCallback(async () => {
    setAuthError('');
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = formatFirebaseError(err);
      setAuthError(msg);
      showToast(msg, 'error');
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    setAuthError('');
    await signOutUser();
    showToast('Signed out of Zulora Network.', 'info');
  }, [showToast]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const unreadChatsCount = useMemo(
    () =>
      user?.uid
        ? chatThreads.filter((t) => Array.isArray(t.unreadBy) && t.unreadBy.includes(user.uid)).length
        : 0,
    [chatThreads, user?.uid]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      authError,
      clearAuthError: () => setAuthError(''),
      loginWithGoogle,
      logout,
      connections,
      follows,
      notifications,
      unreadNotificationsCount,
      chatThreads,
      unreadChatsCount,
      globalSearch,
      setGlobalSearch,
      showToast,
    }),
    [
      user,
      profile,
      loading,
      authError,
      loginWithGoogle,
      logout,
      connections,
      follows,
      notifications,
      unreadNotificationsCount,
      chatThreads,
      unreadChatsCount,
      globalSearch,
      showToast,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <span>{t.text}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="Dismiss message"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
