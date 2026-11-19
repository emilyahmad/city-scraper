# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

`AGENTS.md` holds the full project rules (product overview, tech stack, UI quality bar, quiz flow). Read it before building a feature. The essentials are summarized below. The plan text at the end of that file is aspirational: Clerk, GetStream, Supabase, TanStack Query and the Python workers aren't installed, so trust the code where they differ.

## Commands

- `npm start` — Expo dev server (`npm run ios` / `android` / `web` to target a platform)
- `npm run lint` — `expo lint` (ESLint with `eslint-config-expo`)
- Type-check: `npx tsc --noEmit` (strict mode is on)
- There is no test runner configured yet.
- Debug the scrapers: with the dev server running, call `GET /api/events` directly and read the `sources` array. The app ignores that array, so a failing source doesn't show up in the UI.

## Deploying

The API and the app ship separately, so a change that touches both needs both commands. `lib/` code imported by the API route only reaches production through the hosting deploy.

- API and web (EAS Hosting, https://emilyahmad.expo.app): `npx expo export -p web && eas deploy --prod`
- App (EAS Update on the `production` branch, opened in Expo Go): `npm run update -- --message "..."`. It exports plain JS because Expo Go can't run Hermes bytecode. Custom native code won't run in Expo Go.
- `dist/` and `dist-update/` are gitignored build output from these commands. Don't edit them.
- The app finds the API through the `origin` on the `expo-router` plugin in `app.json`. Changing that origin requires publishing an app update.

## Architecture

### App

- **Routing**: Expo Router (file-based) in `app/`, with typed routes and the React Compiler enabled in `app.json`. Screens only compose components, hooks and stores. Reusable UI goes in `components/`, hardcoded data in `data/` (e.g. `data/settings.ts` drives the settings screen), images through `constants/images.ts`.
- **Auth flow**: the root `Stack` in `app/_layout.tsx` uses `Stack.Protected` guards to route between `(auth)/sign-in`, `(auth)/quiz` and `(tabs)` (`index`, `pinned`, `settings`), based on `store/auth.ts`. Sign-in is by email with a 6-digit code (Supabase `signInWithOtp`/`verifyOtp`; the email templates send `{{ .Token }}` through Resend on emoolie.com), then a first name for new accounts. The user id is the Supabase user id; the session itself lives in `lib/supabase.ts`'s storage. The display name shown and edited in settings lives in `store/profile.ts`. Before email sign-in, accounts were lowercased first names: the one signed in at the upgrade is kept as `legacyUserId`, and the first brand-new email account claims its data.
- **Per-user data on one device**: `store/events.ts` and `store/preferences.ts` hold the signed-in user's data at the top level and stash everyone else's under `users[userId]`. Sign-in/sign-out call each store's `switchUser`, so new per-user state must go through that path too. Data saved before per-user storage is unowned (`userId: null`) and claimed by the next user who signs in. `components/AdminModal.tsx` (testing only) lists and deletes these accounts.
- **Database (Supabase)**: `lib/sync.ts` keeps the signed-in user's preferences, pins, archives and profile in their row of `user_data` (schema in `supabase/migrations/`, private to its owner through row level security), so they follow the email account to any phone. The stores stay what the app runs on: changes are pushed about 1.5s later, and on sign-in and each return to the foreground the row is loaded instead if it changed since this device last synced (`updated_at` vs the device's last sync; the row wins when both changed). A returning user's row is loaded by the sign-in screen before the first render, so they skip the quiz. A new field in any synced store needs a column (new migration) and a line in `currentRow`/`applyRow`. Each preference also has its own column generated from the `preferences` JSON (e.g. `age`, `interests` as `text[]`), and `email` is copied from `auth.users` by a trigger, so a new preference key only needs a generated column in a migration. Without `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env.local`, `supabase` is null, sync is off and sign-in shows an error.
- **Stores**: Zustand + AsyncStorage in `store/`. When changing a persisted shape, bump its `version` and add a `migrate`. New preference fields also need a default in `DEFAULT_VALUES`, which `withDefaults` fills into older saved values.
- **Preferences are plain strings** (`PreferenceValues`, e.g. days `"Fri, Sat, Sun"`, times `"6:00 PM - 10:00 PM; Sat, Sun: 1:00 PM - 3:00 PM"`). `lib/times.ts` parses and formats the times format. `useEvents` sends every `PreferenceValues` field to the API unchanged as a query param, so adding a preference key adds a param. Optional fields are `''` when not given: `address`, and the audience fields `culture`, `school`, `university`, `company` (comma-separated). `age` and `gender` are required by the quiz but `''` for users who onboarded before they existed.
- **Pinned and archived state is client-only**: `store/events.ts` keeps pinned events as whole objects (the scraped feed changes, so a pinned event may drop out of it) and archived events as ids (`archivedIds`, every one, for filtering) plus the latest 100 whole (`archivedEvents`, for the Pinned page's Archived section). On the discover card stack, swiping left archives and swiping right pins; on the Pinned page, swiping an archived card right pins it again. `app/(tabs)/index.tsx` filters both out of the feed. The server doesn't know about them.
- **Past events**: once an event's `endAt` passes (`isPast` in `hooks/useNow.ts`), the discover feed and search results drop it, and the Pinned page moves a pinned one from its category into a collapsed Past section. This is derived on render, not stored. `useNow` ticks when the next event ends and when the app returns to the foreground, so screens update without a refetch.
- **Bottom sheets**: modals (e.g. `EditNameModal`, `AdminModal`) wrap their content in `components/SheetModal.tsx`, which mounts children only while open so their state resets each time.
- **Platform files**: `components/EventMap.tsx` uses `react-native-maps`; `EventMap.web.tsx` is the web placeholder. Keep their props in sync.
- **Path alias**: `@/*` maps to the repo root (e.g. `@/global.css`, `@/components/...`).

### Events pipeline

Events are real and scraped on demand. There is no database. `hooks/useEvents.ts` refetches whenever preferences change, using a relative URL that resolves to the dev server in development and to the `origin` above in production.

`GET /api/events?location=&address=&distance=&days=&times=&interests=&age=&gender=&culture=&school=&university=&company=` (`app/api/events+api.ts`) runs these steps:

1. Geocodes the city (`lib/cities.ts`, Open-Meteo, cities only, which also gives its country and time zone) and, if given, the home address (`lib/addresses.ts`, Photon, which allows search-as-you-type). Distances are measured from the address, falling back to the city center. Sets a 14-day window. The response includes this `center`, so the map can open on the right city even when nothing matches.
2. `scrapeEvents` (`lib/scrapers/index.ts`) runs every source with `Promise.allSettled`, so one failing doesn't stop the others. The response's `sources` array reports each source's status.
3. `normalize` (`lib/scrapers/normalize.ts`) turns each `RawEvent` into an `EventItem`, with categories from `lib/categorize.ts`: `category` is the main one (card color and map pin), `categories` lists every one the event fits, and `sourceTags` keeps the source's own labels for matching. Events without coordinates or a valid start time are dropped, so they never reach the map.
4. `rankEvents` (`lib/ranking.ts`) dedupes across sources (same title and local date), filters by distance, window and availability, then applies `audienceFit` (`lib/audience.ts`): events explicitly not for the user (e.g. 21+ for a 19-year-old, women-only for a man) are dropped, and events naming the user's school, company or culture get up to +60. Then it scores: interest match (×100, up to 1.5 for matching several interests) outweighs distance and how soon the event starts. A specific match beats a broad one: the interest's name in the title (1.0) > in the source's tags (0.9) > a synonym from `KEYWORDS` in `lib/categorize.ts` (0.8) > a broad interest as the main category (0.6) > the name in the description (0.5) > a synonym only in the description, or a broad interest as a secondary category (0.4) > only sharing a niche interest's parent category (0.3). Events scoring under 0.5 are dropped, so the feed only shows events matching the user's interests. The audience bonus can lift a nearby event past a weaker match.

**Search** (`q` param, `hooks/useEventSearch.ts`): sources search for the query instead of the interests, then `nearbyEvents` keeps every event within the distance and window (audience exclusions still apply, interests and availability don't) and `lib/search.ts` filters and orders them by the query. The discover screen shows the feed's own matches first and appends the wider results below them.

Things to know when working on this:

- **Sources**: Luma (its internal discover API, by coordinates), Meetup (GraphQL `api.meetup.com/gql-ext`, no token needed for search), Eventbrite (city search pages' `window.__SERVER_DATA__`, e.g. `/d/france--paris/`, plus optional official-API price lookups), NYC Parks (live JSON feed; the Open Data dataset is stale), Que faire à Paris (the City of Paris's open-data export; French tags are translated to English in the scraper), Resident Advisor (GraphQL `ra.co/graphql`, the RA area nearest the city, or the country-wide one), and key-gated Ticketmaster, SeatGeek and PredictHQ.
- **Keys** go in `.env.local` (see `.env.example`). A source without its key is skipped and reported as `skipped`.
- **Interest searches**: Meetup, Eventbrite, Ticketmaster, SeatGeek and PredictHQ also search for each interest (the first 3–5), sorted niche-first by `bySpecificity`, since a niche search finds events the general feed misses. New interests need synonyms in `KEYWORDS` (`lib/categorize.ts`), since listings rarely use a niche's exact name.
- **Where sources run**: a source's optional `covers(query)` in `SOURCES` decides whether it runs for the user's city. NYC Parks only runs within 40 miles of NYC and Que faire à Paris within 40 miles of Paris. Eventbrite runs anywhere outside the US, but in the US only near NYC, because US page slugs need a state code the geocoder doesn't give. A city with no Eventbrite page (404) returns no events instead of failing. The others run anywhere.
- **Cache**: results are cached for 30 min per source on `globalThis` (the dev server re-runs API modules per request). The cache stores the promise, so concurrent requests share one scrape, and failures are evicted. Each source's `cacheKey` must include whatever its query depends on. Bump `CACHE_VERSION` in `lib/scrapers/index.ts` when the `EventItem` shape changes, since the dev cache outlives code reloads.
- **Time zone and currency**: `geocodeCity` returns the city's IANA time zone and country. Ranking checks availability and same-day dedupe in that zone, and the API tags every event with `timeZone` and `currency` (`lib/currency.ts`, from the country) before returning it. The cards format times and prices with them, falling back to New York and USD for events pinned before these fields existed. Scrapers get the city as `query.city`, for sources that list by city or need a fallback time zone.
- **Adding a source**: write a `Scraper` returning `RawEvent[]` (`lib/scrapers/types.ts`) using the helpers in `lib/scrapers/http.ts`, register it in `SOURCES` in `lib/scrapers/index.ts`, and add it to `EventSource` and `SOURCE_LABELS` (`constants/categories.ts`).

### Styling

- **NativeWind v5 (`5.0.0-rc.0`) on Tailwind 4 and `react-native-css`**, not v4. Don't use v2/v4 patterns (no `tailwind.config.js`, no `babel` preset). Don't upgrade NativeWind without approval.
- Theme and utilities live in `global.css`, imported once in `app/_layout.tsx`. Put reusable class groups there as BEM-named classes with `@apply` (e.g. `.empty-state__title`).
- Per `AGENTS.md`, use Tailwind classes, with `StyleSheet` only where they can't do the job (e.g. `StyleSheet.absoluteFill` on the map). The `style` prop is for runtime values such as safe-area insets and Reanimated styles.
- **Screen sizes**: tablets and desktop web get centered columns. Content is capped with `w-full max-w-[...] self-center` (640px for lists and the detail card, 480px for the card stack and sign-in, 600px for sheets via `.edit-modal__panel`), and the tab bar is capped in JS (`TAB_BAR_MAX_WIDTH`). Swipe thresholds use `Math.min(width, CONTENT_MAX_WIDTH)`, not the raw window width. `app.json` allows every orientation and sets `supportsTablet`, and `app/_layout.tsx` locks phones to portrait at runtime.
- The app is dark throughout. Each tab screen has its own block: `.discover-screen` (full-screen map with a card stack on top), `.tab-screen` (pinned) and `.settings-screen`.
- **Metro config** (`metro.config.js`) wraps the default config with `withNativewind`. NativeWind v5 replaces `react-native` with its own wrapper that lacks `AssetRegistry`, so on native a custom `resolveRequest` hands the real `react-native` to `expo-asset` and `expo-image`. On web it must keep resolving to `react-native-web`. Keep that workaround if you touch the resolver.
