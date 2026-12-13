# Zulora Network (`zulora-identity`)

Zulora Network is a LinkedIn-inspired professional and business discovery platform built with **Next.js App Router (TypeScript)**, **Firebase Authentication (Google Sign-In)**, **Cloud Firestore**, and **Cloudinary** for images and heavy video showcases.

## Core Features

- **Google Sign-In & Identity Onboarding**: Firebase Authentication (`signInWithPopup` with automatic `signInWithRedirect` fallback for in-app browsers) automatically bootstraps `users/{uid}` and claims a unique `/u/[handle]` slug.
- **Rich Profile & Frame Badges**: Edit First/Last Name, Pronouns, Headline, Location, Website, Bio, Skills, Experience entries, and switch photo frame badges (**Original**, **#OpenToWork**, **#Hiring**) while preserving your original avatar URL.
- **Cloudinary Image & Heavy Video Engine**: Direct unsigned uploads to `https://api.cloudinary.com/v1_1/g2udlmgl/auto/upload` (`upload_preset: zulora_unsigned`, default folder `zulora_products`, selectable folders) with real-time `XMLHttpRequest` progress bars, cancel/retry, client-side MIME/size/duration guardrails (up to 10 MB images / 100 MB videos), and automatic `f_auto,q_auto` delivery transforms.
- **Two-Layer Networking**: One-way **Follow / Following** plus mutual 1st-degree **Connections** (Invitations Accept/Ignore, People You May Know, and directory search).
- **Business & Service Listings**: Create, search, filter, bookmark, and inquire directly on business/service listings via real-time chat.
- **Real-Time Social Chat & Notifications**: Firestore-backed 1-on-1 messaging (`chats/{chatId}/messages`) with unread indicators, listing attachment cards, and live notifications.
- **Google Search Indexing & SEO**: Server-rendered `/u/[handle]` pages with dynamic `generateMetadata`, canonical tags, `Person` / `Organization` + `Offer` JSON-LD structured data, `robots` visibility control (`index, follow` vs `noindex, nofollow`), and dynamic `/sitemap.xml` + `/robots.txt`.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Optional environment overrides are documented in `.env.local.example` (exact Zulora defaults for Firebase `zulora-networks` and Cloudinary `g2udlmgl` / `zulora_unsigned` are built in).

---

## Firebase Setup & Recommended Firestore Security Rules

1. In **Firebase Console → Authentication → Sign-in method**, enable **Google**.
2. In **Authentication → Settings → Authorized domains**, add:
   - `localhost`
   - Your Vercel production domain (e.g. `zulora-network.vercel.app`) and custom domain.
3. In **Firestore Database → Rules**, deploy rules such as:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    match /users/{uid} {
      allow read: if resource.data.isPublic == true || (isSignedIn() && request.auth.uid == uid);
      allow create, update: if isSignedIn() && request.auth.uid == uid;
    }

    match /handles/{handle} {
      allow read: if true;
      allow create, update: if isSignedIn() && request.resource.data.uid == request.auth.uid;
      allow delete: if isSignedIn() && resource.data.uid == request.auth.uid;
    }

    match /connections/{pairId} {
      allow read: if isSignedIn() && request.auth.uid in resource.data.participants;
      allow create: if isSignedIn() && request.auth.uid in request.resource.data.participants;
      allow update, delete: if isSignedIn() && request.auth.uid in resource.data.participants;
    }

    match /follows/{followId} {
      allow read: if isSignedIn();
      allow create: if isSignedIn() && request.resource.data.followerUid == request.auth.uid;
      allow delete: if isSignedIn() && resource.data.followerUid == request.auth.uid;
    }

    match /posts/{postId} {
      allow read: if true;
      allow create: if isSignedIn() && request.resource.data.authorUid == request.auth.uid;
      allow update: if isSignedIn();
      allow delete: if isSignedIn() && resource.data.authorUid == request.auth.uid;

      match /comments/{commentId} {
        allow read: if true;
        allow create: if isSignedIn() && request.resource.data.authorUid == request.auth.uid;
      }
    }

    match /listings/{listingId} {
      allow read: if true;
      allow create: if isSignedIn() && request.resource.data.ownerUid == request.auth.uid;
      allow update: if isSignedIn();
      allow delete: if isSignedIn() && resource.data.ownerUid == request.auth.uid;
    }

    match /chats/{chatId} {
      allow read, create, update: if isSignedIn()
        && request.auth.uid in (resource != null ? resource.data.participants : request.resource.data.participants);

      match /messages/{messageId} {
        allow read, create: if isSignedIn()
          && request.auth.uid in get(/databases/$(database)/documents/chats/$(chatId)).data.participants;
      }
    }

    match /notifications/{notifId} {
      allow read, update: if isSignedIn() && resource.data.recipientUid == request.auth.uid;
      allow create: if isSignedIn();
    }
  }
}
```

---

## Deploying to Vercel

1. Push this repository to GitHub (`panwarshiven612-cloud/zulora-network`, branch `main`).
2. Open [Vercel](https://vercel.com/new) and import `panwarshiven612-cloud/zulora-network`.
3. Confirm **Framework Preset** is **Next.js**. In **Project Settings → Build and Deployment**, clear any manually forced Output Directory such as `out`; let the Next.js preset manage its output.
4. Set `NEXT_PUBLIC_SITE_URL` to your production URL in **Project Settings → Environment Variables** and add the Firebase and Cloudinary values from `.env.local.example`.
5. Click **Deploy**.
6. Copy your deployed Vercel domain and add it to **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works in production.

---

## Google Search Console & Sitemap Verification

1. Open [Google Search Console](https://search.google.com/search-console) and add your Vercel domain (`https://zulora-network.vercel.app`) as a URL-prefix or Domain property.
2. Verify ownership using the HTML meta tag or DNS TXT record provided by Google Search Console.
3. Open **Sitemaps** in the left sidebar and submit:
   ```text
   https://zulora-network.vercel.app/sitemap.xml
   ```
4. Every user with **Public Search Discovery** enabled (`isPublic === true`) in `/settings` is automatically included in `/sitemap.xml` and serves server-rendered metadata + `Person`/`Organization` JSON-LD at `/u/[handle]`.
