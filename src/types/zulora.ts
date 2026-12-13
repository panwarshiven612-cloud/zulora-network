export type ProfileFrameMode = 'original' | 'open_to_work' | 'hiring';

export type EntityType = 'Person' | 'Organization';

export type WhoCanConnect = 'everyone' | 'followers';

export type WhoCanMessage = 'everyone' | 'connections_followers' | 'off';

export interface CloudinaryMediaItem {
  id?: string;
  secureUrl: string;
  publicId: string;
  resourceType: 'image' | 'video' | 'raw';
  format?: string | null;
  width?: number | null;
  height?: number | null;
  bytes?: number | null;
  duration?: number | null;
  caption?: string;
  ownerUid?: string;
  createdAt?: string;
}

export interface ExperienceEntry {
  id: string;
  title: string;
  organization: string;
  location?: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  description?: string;
}

export interface PrivacySettings {
  whoCanConnect: WhoCanConnect;
  whoCanMessage: WhoCanMessage;
}

export interface NotificationPreferences {
  connections: boolean;
  followers: boolean;
  messages: boolean;
  feedEngagement: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  handle: string;
  firstName: string;
  lastName: string;
  displayName: string;
  pronouns: string;
  headline: string;
  category: string;
  entityType: EntityType;
  location: string;
  website: string;
  bio: string;
  avatarUrl: string;
  originalAvatarUrl: string;
  avatarPublicId: string;
  coverUrl: string;
  coverPublicId: string;
  frameMode: ProfileFrameMode;
  skills: string[];
  experience: ExperienceEntry[];
  portfolioMedia: CloudinaryMediaItem[];
  isPublic: boolean;
  followersCount: number;
  followingCount: number;
  connectionsCount: number;
  privacy: PrivacySettings;
  notificationPrefs: NotificationPreferences;
  onboardingComplete?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConnectionRecord {
  id: string;
  participants: string[];
  requesterUid: string;
  recipientUid: string;
  status: 'pending' | 'accepted' | 'ignored';
  note?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FollowRecord {
  id: string;
  followerUid: string;
  targetUid: string;
  createdAt?: unknown;
}

export interface FeedPost {
  id: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorHeadline: string;
  authorAvatar: string;
  authorFrame: ProfileFrameMode;
  text: string;
  tags: string[];
  media: CloudinaryMediaItem[];
  likes: string[];
  likesCount: number;
  commentsCount: number;
  visibility: 'public' | 'connections';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PostComment {
  id: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  text: string;
  createdAt?: unknown;
}

export type ListingCategory =
  | 'Tech & AI'
  | 'Local Business'
  | 'Agency'
  | 'Freelance'
  | 'Product'
  | 'Education'
  | 'Consulting'
  | 'Other';

export interface ListingItem {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerHandle: string;
  ownerAvatar: string;
  title: string;
  category: ListingCategory | string;
  priceLabel: string;
  location: string;
  remote: boolean;
  description: string;
  tags: string[];
  media: CloudinaryMediaItem[];
  savedBy: string[];
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatParticipantMeta {
  uid: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  frameMode: ProfileFrameMode;
}

export interface ChatThread {
  id: string;
  participants: string[];
  participantMeta: Record<string, ChatParticipantMeta>;
  lastMessage: string;
  lastMessageAt?: unknown;
  lastSenderUid: string;
  unreadBy: string[];
  createdAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderUid: string;
  text: string;
  listingRef?: {
    id: string;
    title: string;
    priceLabel?: string;
  } | null;
  mediaUrl?: string | null;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar: string;
  type:
    | 'connection_request'
    | 'connection_accepted'
    | 'follow'
    | 'like'
    | 'comment'
    | 'listing_inquiry'
    | 'message';
  title: string;
  body: string;
  linkHref: string;
  read: boolean;
  createdAt?: unknown;
}
