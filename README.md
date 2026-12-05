# EstateHub

A full-stack property marketplace for the United States. Home seekers search, save and enquire about homes for sale and rent. Verified agents list and manage properties. Admins moderate everything from a live console. Changes reach every open browser instantly over WebSockets.

**Stack:** Python 3.12 · Django 5.1 · Django REST Framework · Django Channels (WebSockets) · PostgreSQL 16 · JWT auth · React 18 (Vite) · Framer Motion · Leaflet + OpenStreetMap · Pytest · Vitest · Docker · GitHub Actions

No API keys, accounts or paid services are needed to run it.

**Live demo:** https://estatehub-pro-atxx.vercel.app *(the live demo runs the commercial edition; this repository contains the core app. The backend may take about a minute to wake up.)*

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Run it](#run-it)
- [Demo accounts](#demo-accounts)
- [Tests and quality checks](#tests-and-quality-checks)
- [API overview](#api-overview)
- [Real-time events](#real-time-events)
- [Security](#security)
- [Configuration](#configuration)
- [Screenshots](#screenshots)
- [Roadmap](#roadmap)

## Features

### For home seekers
- **Buy or rent:** switch between homes for sale and rentals. Rents are shown per month.
- **Search that fits a property site:** dropdowns built from real data (states and areas with listing counts, narrowing to the chosen state), a two-handle price slider on a logarithmic scale, bedroom buttons, "must-have" amenities and sorting. Filters apply as you change them and live in the URL, so any search can be shared.
- **Compact on desktop, a drawer on mobile:** a single-row filter bar with pop-out panels on desktop. On phones, a side drawer with a live "Show 12 properties" count.
- **Maps:** a list-and-map split view with price-tag pins that highlight together with the matching card, a "Search this area" button after panning, and **Near me**, which sorts results by distance with a radius filter.
- **Listing pages:** a photo mosaic with a full-screen viewer, key facts, amenities, a location map with directions, and a **mortgage estimate** (for sales) or **move-in cost** (for rentals: security deposit and broker fee). Also similar homes, share, and save.
- **Saved homes:** heart any listing. Savers get a **live alert when the price drops**.
- **Messages (live chat):** an inquiry starts a private conversation with the listing's agent. Replies arrive instantly, with unread badges, "Sent / Seen" read receipts, day separators and notifications when you're elsewhere in the app. Only the buyer and that agent can see the thread.
- **Find an agent** (`/agents`): a directory of verified agents with photo, agency, star rating, review count, active listings for sale and rent, and the areas they cover. Search by name, agency or area; filter by state, speciality and minimum rating; sort by rating, reviews, listings, name or newest. Each card has Call, Email and View profile buttons.
- **Report a listing:** flag scams or wrong details for admin review.
- **Rate agents:** seekers who have actually messaged an agent can leave a 1–5★ review with a comment, once per agent (they can edit it later). Ratings show on listing pages and agent profiles, with a star breakdown. Reviewers show as "first name + initial".
- **Onboarding:** an animated welcome on the first visit, then choose "find a home", "I'm an agent" or "just browsing". Seekers set their city, type and budget, and their first search opens already filtered.

### For agents
- **Verification first:** agents apply with a licence or registration number. They can't publish anything until an admin approves them, which keeps fake listings out.
- **Listing manager:** create and edit listings with a main photo, up to 12 gallery photos (checked for type and a 5 MB limit in the browser and on the server), amenities, sale or rent, and a draggable map pin (address lookup, current location or click-to-place). Switch listings between draft and published, and see **view counts**.
- **Profile picture and bio:** agents add, change or remove their picture and edit their bio from My listings. They show on their profile, in Find an agent and next to every listing.
- **Public profile page** with contact buttons, agency, areas, sale and rent counts, all active listings, their rating and reviews. Agents can **reply publicly** to each review, and get a live notification when someone reviews them.
- **Inbox:** every buyer conversation in one place. Reply in the chat, see the buyer's phone and email, and move each inquiry through `new → contacted → closed` from the thread header.

### For admins (`/console`)
- **Overview:** headline numbers (count-up animation), an inquiries-per-day chart and top cities, all updating live.
- **Insights:** the buyer funnel (views → saves → inquiries → agent replied → closed, with the conversion rate at each step), the most-saved homes, the amenities buyers save most, and average prices and ranges by area for sale and rent.
- **Agents:** per-agent listings, views, saves, inquiries, **response rate** (colour-coded), **typical reply time**, rating and last login. It shows who to feature and who is losing buyers.
- **Reviews:** hide abusive or spam reviews, or restore them. Honest criticism stays.
- **Activity log:** a read-only audit trail of every moderation action: approvals, rejections, report outcomes, hidden reviews, account changes and staff edits to other people's listings.
- **Agent approvals:** approve, or reject with a reason the applicant sees instantly.
- **Reports:** dismiss a flagged listing, or unpublish it in one click.
- **Listings and users:** search, publish/unpublish, delete, filter users by role, deactivate accounts.
- Django's built-in admin stays available as a back office.

### Across the app
- **Real-time everywhere:** a single WebSocket per tab (it reconnects by itself) pushes listing changes, inquiries, status updates, approvals, reports and price drops. A green dot in the top bar shows the connection is live.
- **Motion:** page transitions, staggered cards, an animated logo, shared-layout tab and menu indicators, and a slide-in mobile menu. All of it respects the operating system's "reduce motion" setting.
- **Responsive and accessible:** works from phone to desktop. Uses keyboard-usable sliders and popovers, ARIA labels, live regions for updating counts, and visible focus.
- **SEO basics:** a page title and meta description for every route (listing pages use the property's own title and price).

## Architecture

```
frontend/  React SPA (Vite)
  src/api.js          one fetch wrapper: JWT header, automatic token refresh
  src/realtime.js     one reconnecting WebSocket, useRealtime("event", handler) hook
  src/map/            Leaflet maps (loaded only when a map is shown)
  src/pages/          screens; src/pages/console/ is the admin console
backend/   Django + DRF + Channels
  config/      settings (env-driven), URLs, ASGI (HTTP + WebSockets)
  accounts/    custom User, JWT auth, onboarding preferences, agent applications, password reset
  listings/    listings, photos, amenities, saved homes, reports, search/geo filters, facets, seed data
  inquiries/   buyer-to-agent messages
  console/     staff-only API for the admin console
  realtime/    WebSocket consumer and model-signal → event broadcasting
  tests/       Pytest suite (REST, WebSockets, signals, seed)
```

**How the frontend and backend connect:** React calls JSON endpoints under `/api/` with `fetch`. In development, Vite proxies `/api`, `/media` and `/ws` to Django, so the browser sees one site. After login, the JWT access token goes in the `Authorization` header of every request. For WebSockets, it's sent as the first message rather than in the URL, so tokens never appear in logs.

Design choices worth noting:
- **Querysets scoped to the user.** People only ever see their own inquiries, drafts and saved homes, even if they guess IDs.
- **Events after commit.** WebSocket events fire only after the database transaction commits, so clients never refetch data that isn't saved yet. Payloads are tiny, and clients refetch details over REST.
- **Distance search without PostGIS.** An equirectangular approximation in plain SQL is accurate to well under 1% at city scale and runs on SQLite and PostgreSQL.
- **Logarithmic price slider.** It gives real room at both $1,500 rents and $1.5M homes.
- **N+1 avoided.** The API uses `select_related`/`prefetch_related`, and the "is saved" flag is loaded once per request rather than once per row.

## Run it

### Without Docker (quickest)

```bash
# Backend (uses SQLite when POSTGRES_DB is not set)
cd backend
python -m venv .venv
# Activate: macOS/Linux: source .venv/bin/activate
#           Windows PowerShell: .\.venv\Scripts\Activate.ps1
#           Windows cmd.exe:    .venv\Scripts\activate.bat
pip install -r requirements-dev.txt
# Set DJANGO_DEBUG=true (Windows cmd.exe: set DJANGO_DEBUG=true)
python manage.py migrate
python manage.py seed_demo
python manage.py runserver           # ASGI via Daphne, so WebSockets work

# Frontend, in a second terminal
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. To see the welcome screen again, open a private window.

### With Docker

```bash
cp .env.example .env                 # then set DJANGO_SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build
docker compose exec backend python manage.py seed_demo
```

- App: http://localhost:5173
- API docs (Swagger): http://localhost:8000/api/docs/
- Django admin: http://localhost:8000/admin/

## Demo accounts

`seed_demo` loads 12 US listings (8 for sale, 4 to rent, all with amenities, map pins and real photos) shared between 2 agents, plus an admin, 2 buyers with saved homes, an inquiry with a chat thread, and 2 reviews. It only runs with `DJANGO_DEBUG=true`, because these passwords are public.

| Role | Username | Password | What to try |
| --- | --- | --- | --- |
| Admin | `admin` | `Admin#Estate2026` | `/console`: approve agents, handle reports, watch stats update live |
| Agent | `agent` (Sarah Mitchell) | `Agent#Demo2026` | My listings → Add property; chat with Emily in Messages; reply to your 5★ review |
| Agent | `agent2` (Daniel Reyes) | `Agent2#Demo2026` | Miami, Phoenix, Charlotte and Atlanta listings |
| Buyer | `buyer` (Emily Clarke) | `Buyer#Demo2026` | Saved homes; one inquiry with a chat |
| Buyer | `buyer2` (Marcus Hill) | `Buyer2#Demo2026` | Saved homes; one inquiry marked "contacted" |

**See real-time in action:** open two browser windows side by side (one normal, one private), logged in as `agent` and `buyer`. Open **Messages** in both and chat: messages appear instantly, and "Seen" shows when the other person reads them. Change the status as the agent and Emily's view updates. Lower a saved listing's price and Emily gets a price-drop alert.

**Password reset emails** are printed in the backend terminal during development.

**Photos:** every demo listing has a matching cover photo (house, townhouse, apartment block, villa with pool or land) and a gallery of related rooms and features (living room, kitchen, bedroom, bathroom, plus the pool where there is one). They are real stock photos from [Pexels](https://www.pexels.com), free under the [Pexels License](https://www.pexels.com/license/). They aren't stored in git: the first `seed_demo` run downloads them (about 60 photos, resized to 1600 px) into `backend/listings/stock_photos/`, and later runs work offline. You can also run `python manage.py fetch_stock_photos` first. If a download fails, seeding still finishes, and running it again fills in the gaps.

## Tests and quality checks

```bash
cd backend && pytest --cov              # REST API, WebSockets, signals, seed data
cd backend && ruff check . && ruff format --check .
cd frontend && npm test                 # components and utilities
```

GitHub Actions runs linting, a migrations check, the backend tests against PostgreSQL, and the frontend tests and build on every push and pull request.

## API overview

Interactive docs: `/api/docs/`. Main endpoints:

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register/` | – | Create an account |
| POST | `/api/auth/token/` · `/token/refresh/` · `/logout/` | – | Log in, refresh (rotating), log out (blacklists the refresh token) |
| POST | `/api/auth/password-reset/` · `/password-reset/confirm/` | – | Email a reset link; set a new password |
| GET, PATCH | `/api/auth/me/` | User | Profile and search preferences |
| GET, POST | `/api/auth/agent-application/` | User | Check your agent application, or apply |
| GET, PATCH | `/api/auth/agent-profile/` | Approved agent | Your profile picture (multipart), bio and `remove_photo` |
| GET | `/api/listings/` | – | Search. Filters: `purpose`, `search`, `state`, `city`, `property_type`, `min_price`, `max_price`, `min_bedrooms`, `amenities=slug,slug`, `realtor`, `bbox=s,w,n,e`, `near=lat,lng` + `radius_km`; plus `ordering` (incl. `distance_km`) and `page_size` (≤100) |
| GET | `/api/listings/facets/?purpose=` | – | States and areas (with counts) and the price range, for dropdowns and the slider |
| GET | `/api/listings/{id}/` · `/{id}/similar/` | – | Listing detail (counts a view); up to 4 similar homes |
| POST, DELETE | `/api/listings/{id}/save/` · GET `/api/listings/saved/` | User | Save or unsave; your saved homes |
| POST | `/api/listings/{id}/report/` | User | Report a listing (rate-limited) |
| GET | `/api/listings/mine/` | Agent | Your listings including drafts, with view counts |
| POST, PATCH, DELETE | `/api/listings/…` | Owning agent or staff | Create or edit (JSON or multipart), delete |
| POST, DELETE | `/api/listings/{id}/photos/` · `/photos/{photo_id}/` | Owning agent or staff | Gallery photos |
| GET | `/api/realtors/` · `/api/realtors/{id}/` · `/api/amenities/` | – | Find an agent: `search`, `area`, `purpose=sale\|rent`, `min_rating`, `ordering=rating\|reviews\|listings\|name\|newest`. Profiles include agency, areas, sale and rent counts, `average_rating` and `review_count`; amenity list |
| GET, POST | `/api/realtors/{id}/reviews/` | Read: anyone · Write: seekers who contacted the agent | Reviews, star breakdown, `can_review`, your own review / create or update yours (10 per hour) |
| POST | `/api/realtors/{id}/reviews/{review_id}/reply/` | That agent | Public reply to a review |
| GET, POST, PATCH | `/api/inquiries/` · `/api/inquiries/{id}/` | User | Your conversations (newest activity first, with `unread_count` and `last_message`) / start one; the agent updates status |
| GET, POST | `/api/inquiries/{id}/messages/` | Buyer or agent | Read the thread / reply (`{"body": "..."}`, 60 per minute) |
| POST | `/api/inquiries/{id}/read/` | Buyer or agent | Mark the other person's messages as read |
| GET | `/api/admin/stats/` | Staff | Console numbers and chart data |
| GET, POST | `/api/admin/agent-applications/` · `/{id}/approve/` · `/{id}/reject/` | Staff | Review agents |
| GET, POST | `/api/admin/reports/` · `/{id}/resolve/` | Staff | Review reports, optionally unpublishing the listing |
| GET | `/api/admin/agents/` · `/api/admin/insights/` | Staff | Agent performance; marketplace insights |
| GET, POST | `/api/admin/reviews/` · `/{id}/hide/` · `/{id}/unhide/` | Staff | Moderate reviews |
| GET | `/api/admin/audit-log/` | Staff | Moderation history |
| GET, PATCH | `/api/admin/users/` | Staff | Users by role; activate or deactivate |
| WS | `/ws/events/` | Optional | Live events (see below) |

## Real-time events

One WebSocket per tab at `/ws/events/`. Every visitor joins the `public` group. After sending `{"type": "auth", "token": "<access token>"}`, the socket also joins `user-<id>`, and `staff` for admins.

| Event | Sent to | Used for |
| --- | --- | --- |
| `listing.changed` | public (drafts: owner + staff only) | Search results, listing pages, dashboards refresh in place |
| `listing.price_dropped` | users who saved it | Price-drop alert |
| `inquiry.created` | the listing's agent, staff | Notification and live inbox |
| `message.created` | the buyer and the agent | Chat messages appear instantly; unread badge; notification |
| `message.read` | the buyer and the agent | "Seen" receipts and badge updates |
| `inquiry.updated` | the buyer, staff | Status change appears on the buyer's dashboard |
| `application.submitted` | staff | Approval queue and badge |
| `application.reviewed` | the applicant, staff | Applicant is upgraded to agent on the spot |
| `report.created` | staff | Reports queue and badge |
| `review.changed` | public, the agent, staff | Ratings update live; agent notified of new reviews |
| `audit.created` | staff | Activity log updates live |
| `stats.changed` | staff | Console numbers |

Development uses an in-memory channel layer (one process). For production, set `REDIS_URL` so several server processes share events.

## Security

- **Authentication:** JWT access tokens (30 min) and rotating refresh tokens that are blacklisted on logout. Login, sign-up, refresh and password reset are rate-limited.
- **Passwords:** checked by Django's validators, with a strength meter in the UI. Reset links are single-use and expire after 3 hours, and the reset endpoint never reveals whether an email has an account.
- **Authorisation:** agents must be verified before publishing. Object-level permissions mean agents can only change their own listings. Staff-only endpoints sit under `/api/admin/`. View counts are hidden from the public.
- **Abuse controls:** inquiries are limited to 10 per hour, chat messages to 60 per minute and reports to 5 per hour. There's one conversation per buyer per listing, and threads are visible only to their two participants.
- **WebSockets:** origins are checked against `ALLOWED_HOSTS`, and the token is sent as a message, not in the URL.
- **Privacy:** "Near me" positions are rounded to about 100 m before entering the URL, and are never stored.
- **Uploads:** image type and size are validated on the server.
- **Configuration:** no secrets in code. The app refuses to start in production without `DJANGO_SECRET_KEY`. Security headers are set (nosniff, frame denial, referrer policy, optional HSTS and SSL redirect). Demo data won't load unless debug mode is on.

## Configuration

All settings come from environment variables. See `.env.example`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DJANGO_DEBUG` | `false` | Development mode |
| `DJANGO_SECRET_KEY` | (none) | Required in production |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | Hostnames the site answers to (also checked for WebSockets) |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | (SQLite if unset) | Database |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | Frontend origins allowed to call the API directly |
| `FRONTEND_URL` | `http://localhost:5173` | Used in links inside emails |
| `REDIS_URL` | (in-memory) | Channel layer for real-time across several processes |
| `EMAIL_BACKEND`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` | console backend | Real email sending |
| `VITE_API_URL`, `VITE_WS_URL` | `/api`, same host | Frontend → backend URLs when they're on different domains |
| `VITE_WELCOME_IMAGE` | stock house photo | Photo behind the welcome overlay |
| `STOCK_PHOTO_DIR`, `STOCK_PHOTO_DOWNLOAD` | `backend/listings/stock_photos`, `true` | Where demo photos are kept; whether they may be downloaded |

## Screenshots

<!-- Replace these with real screenshots saved in docs/ -->

| Search with map | Listing page | Live chat | Admin console |
| --- | --- | --- | --- |
| *docs/search.png* | *docs/listing.png* | *docs/chat.png* | *docs/console.png* |

## Business model

How a platform like this makes money. Most of these build on data it already stores:

| Revenue stream | How it works here |
| --- | --- |
| **Agent subscriptions** | Monthly plans by number of active or premium listings. Verification already gates who can list. |
| **Featured and boosted listings** | Agents pay to pin a listing above the rest, or to boost it back up. View counts and saves show them the return. |
| **Verified / top-rated badges** | Ratings and response times become a paid "Top agent" badge or placement, earned on performance. |
| **Lead fees** | Charge per qualified inquiry. Every conversation is already tracked. |
| **Advertising and partners** | Mortgage lenders next to the mortgage calculator, plus movers, interior designers and legal or survey firms. |
| **Paid seeker services** | Title checks, inspection booking, rent payment with escrow. These earn a fee and build trust. |
| **Market data** | The insights (prices by area, demand, amenities) sold to developers, banks and investors. |

## Roadmap

- Payments for subscriptions and featured listings (built into the commercial edition with Stripe and Paystack)
- Owner accounts for private sellers and landlords, deal tracking from viewing to sold or let, and a blog (built into the commercial edition)
- MLS / IDX listing import for US brokerages, plus privacy, terms and Equal Housing Opportunity pages (built into the commercial edition)
- Saved searches with email alerts for new matches
- Viewing appointment booking with agent calendars
- Image uploads to S3-compatible storage with automatic thumbnails
- Response-time badges for agents
- Production deployment with Redis for several server processes

## Licence

© 2026 Michael Adesiyan. All rights reserved. This code is shared for portfolio viewing only; see [LICENSE](LICENSE).
