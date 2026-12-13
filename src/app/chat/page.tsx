'use client';

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Link2, MessageSquare, Search, Send } from 'lucide-react';
import ProfileFrameAvatar from '@/components/ProfileFrameAvatar';
import { useAuth } from '@/context/AuthContext';
import {
  formatFirebaseError,
  getOrCreateChatThread,
  listPublicProfiles,
  markChatThreadRead,
  sendChatMessage,
  subscribeToChatMessages,
} from '@/lib/firebase';
import type { ChatMessage, UserProfile } from '@/types/zulora';

function ChatWorkspaceInner() {
  const searchParams = useSearchParams();
  const requestedThreadId = searchParams.get('thread') || '';

  const { user, profile, chatThreads, connections, follows, loginWithGoogle, showToast } =
    useAuth();

  const [activeThreadId, setActiveThreadId] = useState(requestedThreadId);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [showAttach, setShowAttach] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [directory, setDirectory] = useState<UserProfile[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (requestedThreadId) {
      setActiveThreadId(requestedThreadId);
    }
  }, [requestedThreadId]);

  useEffect(() => {
    if (!activeThreadId && chatThreads.length > 0) {
      setActiveThreadId(chatThreads[0].id);
    }
  }, [chatThreads, activeThreadId]);

  useEffect(() => {
    listPublicProfiles(40)
      .then(setDirectory)
      .catch((err) => showToast(formatFirebaseError(err), 'error'));
  }, [showToast]);

  useEffect(() => {
    if (!activeThreadId || !user?.uid) {
      setMessages([]);
      return undefined;
    }
    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeToChatMessages(
      activeThreadId,
      (msgs) => {
        setMessages(msgs);
        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(
          () => endRef.current?.scrollIntoView({ behavior: 'smooth' }),
          60
        );
      },
      (err) => showToast(formatFirebaseError(err), 'error')
    );
    markChatThreadRead(activeThreadId, user.uid).catch((err) =>
      showToast(formatFirebaseError(err), 'error')
    );
    return () => {
      if (scrollTimer) clearTimeout(scrollTimer);
      unsubscribe();
    };
  }, [activeThreadId, user?.uid, showToast]);

  const activeThread = useMemo(
    () => chatThreads.find((t) => t.id === activeThreadId) || null,
    [chatThreads, activeThreadId]
  );

  const activePartner = useMemo(() => {
    if (!activeThread || !user?.uid) return null;
    const otherUid = activeThread.participants.find((id) => id !== user.uid);
    return otherUid ? activeThread.participantMeta?.[otherUid] || null : null;
  }, [activeThread, user?.uid]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return chatThreads;
    return chatThreads.filter((t) => {
      const otherUid = t.participants.find((id) => id !== user?.uid);
      const meta = otherUid ? t.participantMeta?.[otherUid] : null;
      return (
        meta?.displayName?.toLowerCase().includes(q) ||
        meta?.handle?.toLowerCase().includes(q) ||
        t.lastMessage?.toLowerCase().includes(q)
      );
    });
  }, [chatThreads, threadSearch, user?.uid]);

  const startChatWithMember = async (target: UserProfile) => {
    if (!profile) return;
    try {
      const isConnected = connections.accepted.some((c) => c.participants.includes(target.uid));
      const isFollowerOrFollowing =
        follows.followingIds.has(target.uid) || follows.followerIds.has(target.uid);
      const thread = await getOrCreateChatThread(profile, target, {
        isConnected,
        isFollowerOrFollowing,
      });
      setActiveThreadId(thread.id);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !activeThread) return;
    if (!draft.trim() && !attachUrl.trim()) return;
    const recipientUid = activeThread.participants.find((id) => id !== profile.uid) || '';
    try {
      await sendChatMessage(activeThread.id, profile, recipientUid, {
        text: draft,
        mediaUrl: attachUrl.trim() || null,
      });
      setDraft('');
      setAttachUrl('');
      setShowAttach(false);
    } catch (err) {
      showToast(formatFirebaseError(err), 'error');
    }
  };

  if (!user || !profile) {
    return (
      <div className="card stack-sm" style={{ textAlign: 'center', padding: 40 }}>
        <MessageSquare size={32} style={{ margin: '0 auto', color: 'var(--azure-600)' }} />
        <h1>Zulora Social Chat</h1>
        <p className="muted">
          Sign in with Google to message connections, followers, and business listing owners in real time.
        </p>
        <div>
          <button type="button" className="btn btn-primary" onClick={loginWithGoogle}>
            Continue with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="chat-layout">
      {/* Left Column: Conversations + Quick Start */}
      <aside className="card stack-sm">
        <div className="row-between">
          <h1 style={{ fontSize: '1.15rem' }}>Messages</h1>
          <span className="chip chip-azure">{chatThreads.length}</span>
        </div>

        <div className="row" style={{ gap: 6 }}>
          <Search size={14} color="#64748b" />
          <input
            type="search"
            className="input"
            style={{ padding: '7px 10px', fontSize: '0.84rem' }}
            placeholder="Search conversations..."
            value={threadSearch}
            onChange={(e) => setThreadSearch(e.target.value)}
          />
        </div>

        <div className="stack-sm" style={{ maxHeight: 340, overflowY: 'auto' }}>
          {filteredThreads.length === 0 ? (
            <p className="muted">No conversations yet. Pick a member below to say hello!</p>
          ) : (
            filteredThreads.map((t) => {
              const otherUid = t.participants.find((id) => id !== user.uid);
              const meta = otherUid ? t.participantMeta?.[otherUid] : null;
              const unread = t.unreadBy?.includes(user.uid);
              const active = t.id === activeThreadId;

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveThreadId(t.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: 10,
                    borderRadius: 12,
                    border: `1px solid ${active ? 'var(--azure-200)' : 'transparent'}`,
                    background: active ? 'var(--azure-50)' : 'transparent',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <ProfileFrameAvatar
                    src={meta?.avatarUrl}
                    name={meta?.displayName || 'Member'}
                    frameMode={meta?.frameMode || 'original'}
                    size={40}
                    showBadge={false}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row-between">
                      <strong className="truncate" style={{ fontSize: '0.88rem' }}>
                        {meta?.displayName || 'Zulora Member'}
                      </strong>
                      {unread ? (
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: 'var(--azure-500)',
                          }}
                        />
                      ) : null}
                    </div>
                    <div className="small-meta truncate">
                      {t.lastMessage || `@${meta?.handle || 'member'}`}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <hr className="divider" />

        <div className="stack-sm">
          <strong className="small-meta">Start chat with member</strong>
          <div style={{ maxHeight: 150, overflowY: 'auto' }} className="stack-sm">
            {directory
              .filter((d) => d.uid !== user.uid)
              .slice(0, 8)
              .map((m) => (
                <button
                  key={m.uid}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ justifyContent: 'flex-start', padding: '0 8px' }}
                  onClick={() => startChatWithMember(m)}
                >
                  <span className="truncate">
                    {m.displayName} (@{m.handle})
                  </span>
                </button>
              ))}
          </div>
        </div>
      </aside>

      {/* Right Column: Active Thread */}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {activeThread && activePartner ? (
          <>
            <div className="row-between" style={{ paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
              <Link
                href={`/u/${activePartner.handle}`}
                className="row"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <ProfileFrameAvatar
                  src={activePartner.avatarUrl}
                  name={activePartner.displayName}
                  frameMode={activePartner.frameMode}
                  size={42}
                  showBadge={false}
                />
                <div>
                  <strong style={{ fontSize: '0.98rem' }}>{activePartner.displayName}</strong>
                  <div className="small-meta">@{activePartner.handle}</div>
                </div>
              </Link>
              <Link href={`/u/${activePartner.handle}`} className="btn btn-outline btn-sm">
                View Profile
              </Link>
            </div>

            <div className="chat-messages">
              {messages.length === 0 ? (
                <p className="muted" style={{ textAlign: 'center', margin: 'auto' }}>
                  Start the conversation with {activePartner.displayName}.
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderUid === user.uid;
                  return (
                    <div key={m.id} className={`chat-bubble ${mine ? 'mine' : 'theirs'}`}>
                      {m.listingRef ? (
                        <div
                          style={{
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            marginBottom: 4,
                            opacity: 0.92,
                          }}
                        >
                          Listing: {m.listingRef.title}{' '}
                          {m.listingRef.priceLabel ? `(${m.listingRef.priceLabel})` : ''}
                        </div>
                      ) : null}
                      {m.text ? <div>{m.text}</div> : null}
                      {m.mediaUrl ? (
                        <a
                          href={m.mediaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-block',
                            marginTop: 4,
                            fontSize: '0.78rem',
                            color: mine ? '#e0f2fe' : 'var(--azure-600)',
                            textDecoration: 'underline',
                            wordBreak: 'break-all',
                          }}
                        >
                          {m.mediaUrl}
                        </a>
                      ) : null}
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            {showAttach ? (
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="url"
                  className="input"
                  placeholder="Paste a listing URL or Cloudinary media link..."
                  value={attachUrl}
                  onChange={(e) => setAttachUrl(e.target.value)}
                />
              </div>
            ) : null}

            <form className="row" onSubmit={handleSend}>
              <button
                type="button"
                className="icon-btn"
                aria-label="Attach link or media URL"
                onClick={() => setShowAttach((v) => !v)}
              >
                <Link2 size={17} />
              </button>
              <input
                type="text"
                className="input"
                placeholder="Write a message..."
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!draft.trim() && !attachUrl.trim()}
              >
                <Send size={15} /> Send
              </button>
            </form>
          </>
        ) : (
          <div style={{ margin: 'auto', textAlign: 'center', padding: 30 }}>
            <MessageSquare size={32} style={{ margin: '0 auto 8px', color: 'var(--text-muted)' }} />
            <p className="muted">Select a conversation or choose a member to start chatting.</p>
          </div>
        )}
      </section>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="card">Loading chat workspace...</div>}>
      <ChatWorkspaceInner />
    </Suspense>
  );
}
