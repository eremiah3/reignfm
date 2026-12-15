# REIGNFM

React + Vite + Firebase Firestore. Run: `npm install`, copy `.env.example` to `.env`, `npm run dev`.

## Firebase setup
1. Create a Firebase project and a Firestore database; add a Web app and paste its settings into `.env`.
2. Deploy the rules: `npx firebase-tools deploy --only firestore:rules`. Form submissions stay private. The public client can read the published radio schedule, regional collections and verified stations; only authorized station admins can change schedule or directory data.
3. Submissions land in `contactMessages`, `musicRequests`, `listenerShoutouts`, `listenerFeedback` and `partnershipEnquiries` with `status: "new"` and a server `createdAt`. Nothing is published automatically.
4. Strongly recommended before launch: turn on Firebase App Check (reCAPTCHA) to cut spam at the server. The form also has a honeypot, a minimum fill time and a 30 second cooldown, but those run in the browser.
5. Email notifications are NOT implemented. Firestore does not send email. To get one at your address, add a Cloud Function triggered on `contactMessages` that sends through a provider (SendGrid, Resend, SMTP) with keys stored as Firebase secrets, never in `.env`.

## Radio schedule administration
1. In Firebase Authentication, enable the Email/Password provider and create an account for each station scheduler.
2. In Firestore, create `admins/{USER_UID}` for each scheduler and set `{ "enabled": true }`. Get the UID from Firebase Authentication. Admin documents cannot be created or changed by the website; provision and revoke access through trusted Firebase console tooling.
3. Sign in at `/admin/schedule`. The editor validates all seven days and their contiguous WAT time slots, previews eligible catalog tracks, and saves the published schedule to `radioSchedule/weekly`. The same page manages regional collections and station listings; stations require HTTPS stream and website URLs and explicit verification before publication.
4. The built-in lineup is used until a schedule document is saved. The player chooses tracks from the active slot and switches to the new slot after the current track ends. Configure `VITE_FIREBASE_*` in the deployment environment to enable remote schedule updates and administration.

## Intro and music discovery
- First visits show a skippable, sound-led REIGNFM introduction with a vinyl-record and animated waveform visual; it does not display a globe or map. Returning visits go straight to the site.
- Location is requested only after the visitor chooses **Enter REIGNFM**. Rounded coordinates are used temporarily for an approximate city lookup through BigDataCloud and are not saved. If location or city lookup is unavailable, Lagos, Nigeria is identified as the station reference.
- Discover focuses on the music catalog, genre browsing and search. Regional station records remain admin-managed but are not presented as live broadcasts without verification.
- Audius search results continue to use the existing playback engine. Catalog availability and track rights must be reviewed before production distribution; do not treat a public catalog result as proof of music licensing.

## Hosting
`firebase.json` rewrites every route to `index.html`, so direct refresh works. On Netlify add `/* /index.html 200` to `public/_redirects`.

## Newsroom
The headlines feed combines public RSS feeds from BBC Africa, Al Jazeera, Channels TV, Punch, Premium Times and Vanguard. It displays publisher headlines, categories and images only; story cards do not open article text. The app still uses Firebase for its existing forms, admin and schedule features.

### Local development
Run `npm run dev`. Vite serves both the frontend and `/api/news` on port 5180, so local development needs one command, one process and one port. No news API key is required. Run `npm run test:news` and `npm run build` to validate changes.

### Vercel deployment
Vercel serves `/api/news` from `api/news.js`, using the same multi-source RSS handler as local development. No `VITE_NEWS_API_URL` setting is required for the Vercel deployment.

### Worker deployment
1. Create a Cloudflare account and sign in:
   ```powershell
   npx wrangler login
   ```
2. Deploy the Worker:
   ```powershell
   npm run worker:deploy
   ```
3. If you want the frontend to use the Worker instead of its same-origin API, set `VITE_NEWS_API_URL` to the deployed Worker URL ending in `/api/news` in the frontend build environment, then build and deploy the site. Update `ALLOWED_ORIGINS` in `workers/wrangler.toml` to include the site origin.

The Worker applies origin checks, request validation, bounded feed timeouts, request coalescing, five-minute caching and stale-if-error handling. Browser and server caches expire headlines within 24 hours. Cloudflare plan limits apply.

### News features and source limits
- Feeds are refreshed every five minutes and limited to stories published in the last seven days. The newsroom offers category filters and pagination, but no headline search, article reader, author, summary or full-text view.
- The RSS feeds are independently fetched; if one publisher is unavailable, the other sources can still provide headlines. Review each publisher's feed terms and attribution requirements before production use.

## Other content
- Discover focuses on music search and the artist catalog; the regional globe and collections are not displayed on that page.
- Photos can be added in `public/images/<name>.jpg`. When a local image is missing, the site uses a relevant Unsplash photo.
- Social links: `src/config/site.js`. Artist lists and weights: `src/config/artists.js`.
