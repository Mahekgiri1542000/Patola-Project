# Work progress: GUJ Patolas store

Handover notes. Last updated 4 December 2026 (notifications, email, SMS and checkout OTP added).

For setup, the security design and the go-live checklist, read [README.md](README.md) first. This file covers what has been built, what was tested, and what is still open.

---

## 1. Project at a glance

| | |
|---|---|
| Stack | Next.js 15 (App Router), React 19, Prisma + SQLite (`prisma/dev.db`), Tailwind CSS 4, GSAP, Lenis, Three.js, zod |
| Run (dev) | `npm run dev` (runs `node server.mjs --dev`), then open http://localhost:3000 |
| Run (production) | `npm run build`, then `npm start` (runs `node server.mjs`, which is Next.js plus the live-chat WebSocket on the same port) |
| First-time setup | `npm install`, copy `.env.example` to `.env` and fill it in, then `npm run setup` |
| Admin | Sign in at `/account/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`. **Admins must set up 2FA** (authenticator app) before `/admin` opens |
| Version control | Git, branch `main`, pushed to https://github.com/Mahekgiri1542000/Patola-Project. `.env`, the database (`*.db`) and `uploads/` are not committed |

---

## 2. Completed

### Design and front end
- Fonts: Instrument Serif for headings, Geist for body text, Geist Mono for prices and labels, and Noto Sans/Serif for Devanagari (Hindi) and Gujarati. Set up in [app/layout.tsx](app/layout.tsx) and [app/globals.css](app/globals.css).
- Motion and 3D: GSAP animations, Lenis smooth scrolling, a custom cursor, a horizontal product rail, a velocity marquee and a Three.js scene ([components/motion/](components/motion/), [components/three/](components/three/)).
- Form styling: animated fields shared by all forms ([components/forms/Field.tsx](components/forms/Field.tsx)).
- One consistent button style across the site.
- Collection hover effect and story section fixed ([components/store/CollectionIndex.tsx](components/store/CollectionIndex.tsx)).
- Layout modelled on the sindhoipatola.in reference: header with a dropdown menu, product cards, footer and back-to-top button.
- Generated patola artwork for products without photos ([components/PatolaArt.tsx](components/PatolaArt.tsx)).

### Admin notification pop-ups (7 Dec 2026)
- New-notification toasts showed at the top of the screen, half cut off and covering the search bar. The bell sits in the admin top bar, which uses `backdrop-blur`, and a backdrop-filter makes `position: fixed` children position against that bar instead of the window. The toasts now render into `<body>` with `createPortal` ([components/admin/NotificationBell.tsx](components/admin/NotificationBell.tsx)), so they sit at the bottom-right as intended. Type-checked. Not yet seen live: another session's payment work was half-done in the shared tree, so the app couldn't run at the time.

### Product page: info sections as an FAQ-style accordion (8 Dec 2026)
- "About this piece", "Shipping & returns" and "Care" on the product page ([page.tsx](app/(store)/product/[slug]/page.tsx)) are now an exclusive accordion. They share `name="product-info"` on `<details>`, the built-in HTML way, so opening one closes the others; the first starts open. They slide open and shut where the browser supports `::details-content` + `interpolate-size` (`.product-acc` in globals.css); elsewhere they simply open. Checked live: 100 → 010 → 001.

### Home page: craft-words band under the hero (8 Dec 2026)
- The marquee under the hero ([VelocityMarquee.tsx](components/motion/VelocityMarquee.tsx)) is now a woven band:
  - Ikat borders top and bottom (`.ikat-band`).
  - Smaller craft words (`clamp(1.75rem, 3.2vw, 2.75rem)`, down from 3.75rem), alternating upright maroon and italic teal, each with its own icon in a gold ring (hand, silk, dye drop, air, leaf from `FEATURES`).
  - Faded edges (`mask-image`), so words no longer get chopped at the screen edge.
  - A second, small uppercase line of the shop promises (`ann.*`) running the opposite way.
  - More top room, so the hero's round scroll button doesn't crowd it.
- New props: `items: {text, icon?}[]`, `alternate` (classes for even/odd words: a string pair, since a server page can't pass functions to a client component), `reverse`, `speed`. The promises line repeats its items 3× so one copy is wider than a 2300px screen. Checked live.

### Home page: collection rows redesigned as editorial spreads (8 Dec 2026)
- Each collection row on the home page ([app/(store)/page.tsx](app/(store)/page.tsx)) is now a magazine spread:
  - A sticky side panel with the number ("02 — Collections"), the serif title, the description, "Woven in" colour diamonds (the ground colours of the pieces shown), Pieces / From figures (the lowest active price, via `groupBy`), and a "View all {collection} →" button.
  - Up to 3 pieces in a staggered rhythm (the middle card sits lower).
  - Rows alternate sides, with a large faint numeral behind each spread in the collection's own colour (taken from its first piece).
  - Phones get a swipeable rail of cards (scroll-snap).
- Collections with fewer than 3 pieces get a light dashed "More pieces are on the loom" card with a shuttle crossing the warp (`.loom-shuttle` in globals.css; still for reduced motion), replacing the heavy maroon block.
- New strings `row.wovenIn`, `row.pieces` (en/hi/gu). Checked live at 1536px: Patola Dupattas (3 pieces) and Fabrics (1 piece).
- Follow-up: the card's trust notes (Authenticity certificate / Easy 7-day returns) wrapped left-aligned under centred text; that row is now `justify-center` ([ProductCard.tsx](components/store/ProductCard.tsx)).

### Footer alignment (8 Dec 2026)
- The footer's "We ship with" group sat left-aligned in the right half of the accept/ship strip, leaving a gap at the right. It's now right-aligned from md up (`md:justify-end` on the second group, [Footer.tsx](components/store/Footer.tsx)), so it ends at the divider's edge. Checked on the live site.

### Clipped italic headline (8 Dec 2026)
- The tail of the italic "g" in the hero's "generations." was cut off. Headings with `data-split` rise line by line out of masks that GSAP SplitText creates with `overflow: clip`. The masks now get the class `split-line-mask` (`linesClass: "split-line"` in [MotionRoot.tsx](components/motion/MotionRoot.tsx)), with 0.08/0.14/0.26em padding cancelled by negative margins ([globals.css](app/globals.css)), so overhangs and descenders show without moving the layout. Lines start at `yPercent: 135` so nothing peeks out before rising. Checked on the live site. This applies to every split heading (product names, section titles).

### Accessibility check with the ui-ux-pro-max skill (8 Dec 2026)
- The `ui-ux-pro-max` skill (installed at user level, `~/.claude/skills/`) suggested a "Feature-Rich Showcase / Liquid Glass" design system with Cormorant + Montserrat. Liquid Glass is meant for Apple app chrome; a narrower search returned "Editorial Grid / Magazine" for luxury fashion, which is what the store already uses, so the look was kept.
- Contrast checked for the store's real colour pairs; all body pairs pass 4.5:1. Fixed:
  - **Keyboard focus ring** was marigold on cream, 2.3:1, under the 3:1 WCAG needs. It's now teal (7:1) on light grounds, gold on maroon/ink sections and the footer, and teal again inside light panels there ([app/globals.css](app/globals.css)). Checked with Tab on the live site.
  - **Pointer cursor:** Tailwind 4 gives buttons the arrow cursor; all enabled buttons, `[role=button]`, `summary` and `label[for]` now show the hand.
  - Newsletter placeholder raised to ivory/65 (it was 4.4:1), and the admin toast time is now plain muted (it was 3.7:1).
- Already fine: `prefers-reduced-motion` is respected (GSAP, marquee, cursor, CSS); icon buttons have labels; 40px icon targets meet the WCAG 2.2 web minimum (24px).

### Storefront UI/UX audit fixes (8 Dec 2026)
All 10 audit points are done, plus the new fonts and colours. Tested on a separate dev server at 1536px (home, shop, product, wishlist, footer, newsletter API), then rebuilt and restarted on :3000.
1. **Placeholder colours match the product.** [components/PatolaArt.tsx](components/PatolaArt.tsx) reads colour words (maroon, peacock, mustard, rani pink, mehendi, indigo, black, red…) from the product's **Colour** field, or from its name and slug. The first colour is the ground, the second the motif, the third the accent. `ProductImage` takes a `color` prop. Real photos still win when uploaded.
2. **Hero buttons above the fold.** The H1 is now `clamp(2.75rem, 4.4vw, 4.25rem)` (68px at 1536px), with tighter spacing and a smaller emblem. The hero is screen height minus header. Checked at 1536×730: the buttons end at 644px.
3. **H2s use the serif, in normal case.** `.section-title` is Fraunces at 2–3rem. Spaced capitals are kept only for small `.eyebrow` labels.
4. **Bigger small text.** Body text is 16px; nav, buttons, labels, eyebrows and badges are 13px. Storefront `text-[10–11.5px]` became 13px.
5. **Product cards** ([ProductCard.tsx](components/store/ProductCard.tsx), [CardActions.tsx](components/store/CardActions.tsx)):
   - On hover: a second picture (the next photo, or the reverse of the pattern) and an "Add to bag" bar. The bar is always visible on touch screens; GROUPED products and sold-out items get a link instead.
   - A wishlist heart.
   - A fabric + "Ships in 24 h" note.
   - Each home-page row ends in "View all {collection} (n) →".
6. **Short rows are filled.** A collection with fewer than 4 items gets a "More pieces are on the loom → Explore the collection" tile spanning the empty columns.
7. **Touch hint.** Phones and tablets (`hover: none`) see "Touch and drag across the silk"; the hero canvas allows sideways drags (`touch-pan-y`).
8. **No floating INR/English box.** [LocaleSwitcher](components/prefs/LocaleSwitcher.tsx) now sits in the header (md+, opens down), the footer bottom bar and the phone menu. The chat launcher is a round icon instead of the "Chat with us" pill. A green WhatsApp button sits above it when `STORE_WHATSAPP` is set.
9. **Trust.**
   - Product page: three badges under the price (authenticity certificate, easy 7-day returns, free shipping in India).
   - Footer: newsletter sign-up (new `Subscriber` table, `POST /api/newsletter`, 5 per 10 min per IP, duplicates ignored) and a "Talk to us" block (phone, WhatsApp, Instagram, email from `STORE_PHONE` / `STORE_WHATSAPP` / `STORE_INSTAGRAM` / `STORE_EMAIL` in `.env`, read by [lib/contact.ts](lib/contact.ts)). The block is hidden until at least one is set.
10. **Category tiles** show the name in the serif, larger, with the item count ("4 pieces →").
- **Wishlist:** hearts save to this browser (localStorage). There is a header heart with a count, and a [/wishlist](app/(store)/wishlist/page.tsx) page.
- **Fonts:** Fraunces + **Hind Vadodara** (Latin and Gujarati in one family), with **Hind** for Hindi body text and Noto Serif Devanagari/Gujarati for headings. Geist Mono, DM Sans and Noto Sans Devanagari/Gujarati are removed. `font-mono` now means the body font with tabular figures.
- **Colours:** Patola teal `#1F5C5A` (`teal`, plus `teal-dark`) is the second accent for links, notes and badges. `gold-deep #9A6514` is for gold on cream (review stars). Marigold stays on dark grounds only.
- New strings are in en/hi/gu in [lib/i18n/dict/core.ts](lib/i18n/dict/core.ts) (`card.*`, `row.*`, `col.count`, `wish.*`, `trust.*`, `news.*`, `foot.contact…`).

### Fonts (7 Dec 2026)
- **Replaced on 8 Dec by Fraunces + Hind Vadodara** (see above).
- **Current pairing: "Boutique Luxury", Fraunces Soft + DM Sans**, picked from henu.at's *Trending Font Pairings 2026* (the pairing it recommends for premium e-commerce). This replaced the first choice, Fraunces + Manrope, the same day. Headings: **Fraunces** with optical sizing and `SOFT 100` (fully soft), plus `text-wrap: balance`. Body text: **DM Sans** (optical sizing, line-height 1.65). Paragraphs use `text-wrap: pretty`, so no lone last word. Checked in the browser on the shop page.
- Earlier the same day: Fraunces + Manrope. Body text was then **Manrope**. Codes and order numbers stay **Geist Mono**. Hindi and Gujarati keep Noto Serif/Sans. All load through `next/font/google` in [app/layout.tsx](app/layout.tsx), so they're self-hosted with no Google request from the visitor's browser. The owner chose this pairing from four options.
- Manrope is a little wider than the old Geist, so the main menu uses 12px / 0.12em tracking with `whitespace-nowrap`, and the logo can't shrink ([components/store/HeaderShell.tsx](components/store/HeaderShell.tsx)). Checked in the browser at 1536px: the home page and shop fit on one line.
- To switch fonts later, change the two imports at the top of `app/layout.tsx`. The variables `--font-serif` and `--font-body` stay the same.

### First impression and animations (latest round)
The client's brief from the call: the first impression is the last impression. What was added:
- **Opening curtain** ([components/store/Intro.tsx](components/store/Intro.tsx), styles under "Opening curtain" in [app/globals.css](app/globals.css)):
  - The woven diamond mark draws itself, "GUJ Patolas" rises letter by letter, and a saffron loading line fills.
  - Then the two maroon halves part, with a woven ikat edge, to reveal the hero. About 2 seconds in total.
  - It plays **once per browser session**, on the first visit to the home page only. The `gp_intro` session cookie remembers it; the server reads the cookie in [app/(store)/page.tsx](app/(store)/page.tsx).
  - It's pure CSS, so it plays from the first paint before JavaScript loads. Skipped for visitors who turn on "reduce motion".
  - To change the timing, edit `INTRO_SECONDS` in [components/store/intro-config.ts](components/store/intro-config.ts) and the delays in the CSS together.
- **Hero**:
  - The hero waits for the curtain, then the frame draws its four edges and saffron diamonds settle on the corners.
  - The motif has a slowly turning outer ring, and the buttons pull toward the pointer.
  - The text drifts up and fades as you scroll away.
- **Craft-words strip** under the hero: handmade, pure silk, natural dyes and so on, in the visitor's language. It speeds up as you scroll and runs backwards when you scroll up.
- **Across the whole site**:
  - A maroon sheet lifts off each new page when you navigate ([app/(store)/template.tsx](app/(store)/template.tsx)).
  - A saffron reading-progress line runs across the top ([components/motion/ScrollProgress.tsx](components/motion/ScrollProgress.tsx)).
  - Section titles rise line by line, and product cards appear one after another.
  - The headings on the bag, order-tracking and policy pages rise in.
- **New motion attribute** `data-scroll-out` in [components/motion/MotionRoot.tsx](components/motion/MotionRoot.tsx), next to the existing `data-reveal`, `data-split`, `data-img-reveal` and others. The comment at the top of that file lists them all.
- Checked in the browser, in Hindi with USD: no console errors, and the opening, scroll effects and page transition all work.
- To see the opening again: open a new private window, or delete the `gp_intro` cookie.

### Notifications, email, SMS and checkout OTP (latest round)
- **Admin bell** ([components/admin/NotificationBell.tsx](components/admin/NotificationBell.tsx), API [app/api/admin/notifications/route.ts](app/api/admin/notifications/route.ts)):
  - Checks every 15 seconds and alerts on: new orders, customer cancellations, return requests, low stock and sold out, new chats, new chat messages, and customers asking for a person.
  - New alerts pop up bottom-right with a chime (can be muted) and as desktop alerts (once allowed).
  - The sidebar badges stay live, and a chat alert opens that exact conversation.
- **Customer email** at every order step: placed, confirmed, shipped (with tracking), out for delivery, delivered, cancelled, and return requested, approved, received, rejected or refunded.
  - **SMS** for placed, shipped, out for delivery, delivered, cancelled and refunded.
  - Messages go out in the language the customer ordered in (stored as `Order.lang`). The text is editable in Admin → Languages → "Customer emails, SMS & verification code".
  - Branded email layout in [lib/notify.ts](lib/notify.ts).
- **Admin email and SMS** for each new order and when a chat customer asks for a person, sent to `ADMIN_NOTIFY_EMAIL` and `ADMIN_NOTIFY_PHONE`.
- **Mobile check (OTP) at checkout** ([lib/otp.ts](lib/otp.ts), [app/(store)/checkout/PhoneVerify.tsx](app/(store)/checkout/PhoneVerify.tsx)):
  - A 6-digit SMS code for cash-on-delivery orders (`CHECKOUT_OTP` = cod, all or off). Valid 10 minutes, 5 tries, resend after 30 seconds, rate-limited.
  - Only a hash of the code is stored. A number stays verified for that customer for 180 days.
  - If SMS isn't working, the code is emailed instead.
- **Providers** ([lib/messaging.ts](lib/messaging.ts)):
  - Email: Resend, Brevo or SMTP (for example Gmail). SMS: Fast2SMS or Twilio. All set in `.env`; see `.env.example`.
  - With no provider, nothing is sent and every message is only logged.
- **Admin → Email & SMS** (`/admin/messages`): shows provider status, has a "send a test" button, and lists the log of every message, with phone numbers and emails partly hidden.
- New database tables: `Notification`, `MessageLog`, `OtpCode`. New order columns: `lang`, `phoneVerified`. Added package: `nodemailer` 10.6.3.
- **Tested in the browser (4 Dec):**
  - Code sent and logged; a wrong code shows "4 tries left"; the right code verifies; changing the number asks again.
  - COD order GP261204-AA6D33 placed: customer email and SMS, your email, and bell alerts ("New order", "Sold out").
  - Cancelled by the customer: stock restored, cancellation email and SMS, bell alert.
  - A chat asking for a person: bell alert and your email.
  - All messages were logged only, because no provider is set up yet.

### Admin redesign
A modern back-office layout. It is scoped to the `.admin` class, so the storefront look is unchanged.
- **Frame** ([components/admin/AdminShell.tsx](components/admin/AdminShell.tsx), used by [app/admin/layout.tsx](app/admin/layout.tsx)):
  - Sidebar with icons, grouped into Overview, Sales, Catalogue, People and Settings.
  - It collapses to icons only; the choice is remembered in the `gp_admin_nav` cookie.
  - Live badges show pending orders, open returns and chats waiting for a reply.
  - Top bar with breadcrumbs and an "Add product" button.
  - On phones, a slide-in menu.
- **Quick search (Ctrl K / Cmd K)**: jump to any admin page, add a product or coupon, or search orders and products by what you type.
- **Every admin page** gets rounded cards with soft shadows, pill-shaped status badges, rounded buttons and inputs, and a short fade-in when the page opens. Styles are under "Admin" at the end of [app/globals.css](app/globals.css).
- **Dashboard** ([app/admin/page.tsx](app/admin/page.tsx)):
  - A greeting and a 7 / 30 / 90-day switch (`?range=`).
  - "Needs attention" chips: pending orders, new returns, waiting chats, low stock.
  - Four number cards (revenue, orders, average order, new customers), each with the % change from the previous period and a small trend line.
  - A revenue area chart with hover details ([components/admin/RevenueChart.tsx](components/admin/RevenueChart.tsx)).
  - Bars for orders by status, top sellers and low stock, and a recent-orders table with customer initials.
- Icons are in [components/admin/icons.tsx](components/admin/icons.tsx). The old `AdminNav.tsx` was removed.
- **Not yet checked in a browser:** it type-checks and builds, but the admin needs a 2FA sign-in that only the owner can do.

### Store features
- Home, shop (filters, search, sort), product page, cart drawer, cart page, sticky buy bar and checkout (cash on delivery or manual UPI, plus coupons).
- Customer account: sign-up, sign-in, optional 2FA, order history, order detail with progress, returns.
- Order tracking for guests at `/track` (order number + email).
- Policy pages at `/policies/[slug]`.

### Admin (`/admin`)
- Dashboard with a revenue chart.
- Orders, with status changes and shipments.
- Products, categories, coupons, customers and returns.
- Live chat inbox and the security log.
- **Languages** (new):
  - Add, enable, disable, edit and delete languages.
  - Edit every interface string, with JSON import and export.
  - Translate product, category and coupon content.

### Languages and currency
- Built-in languages: English, Hindi and Gujarati.
- Currency switcher (INR, USD, AED, CAD and others). The choice is saved in the `gp_prefs` cookie, for example `gu.INR`.
- Code:
  - [lib/i18n/index.ts](lib/i18n/index.ts): dictionaries, `makeT`, currencies, `formatMoney`.
  - [lib/i18n/server.ts](lib/i18n/server.ts): loads languages and translations with a 60-second cache, and localizes products, categories, coupons and order lines.
  - [lib/i18n/dict/](lib/i18n/dict/): built-in strings, grouped by area.
  - [components/prefs/LocaleSwitcher.tsx](components/prefs/LocaleSwitcher.tsx): the language and currency picker.
- Database tables: `Language`, `Translation` (interface strings) and `ContentTranslation` (product, category and coupon text).

### Live chat
- Customer chat widget ([components/chat/ChatWidget.tsx](components/chat/ChatWidget.tsx)), using the API at `POST /api/chat` with `{ body, intent?, page? }`.
- Automatic replies for order lookup, returns and shipping, in the customer's language ([lib/chat.ts](lib/chat.ts)).
- Admins answer from `/admin/chat`.
- **Edit and delete in Admin → Chat (7 Dec 2026):** staff can edit their own replies (the pencil icon; customers' and the assistant's words can't be changed) and delete any single message (the bin icon). **Delete chat** removes the whole conversation. Every delete asks "are you sure?" inline, and deleting removes the attachments from `uploads/chat` too. Edited replies show "edited" on both sides and in exports. All changes reach the customer's open chat window instantly over the WebSocket (events `edited`, `deleted`, `threadDeleted` in [lib/chat-bus.ts](lib/chat-bus.ts)). API: `edit`, `delete` and `deleteThread` actions on `POST /api/admin/chat`. Messages edited or deleted while a customer is on polling (socket down) update on their next page load.
- **Export a chat and download its files (7 Dec 2026):** `GET /api/chat/export?format=txt|zip` ([app/api/chat/export/route.ts](app/api/chat/export/route.ts)). The txt is a dated transcript (IST). The zip has the transcript plus every photo and PDF sent in the chat, built by [lib/zip.ts](lib/zip.ts) without a new dependency. Customers get their own chat from the "⋯" menu in the chat header. Admins use **Export chat** and **Download files** in Admin → Chat (`&thread=`), and need the chat permission. Each photo also has its own download button, which uses `?download=1` on the file route. Tested: the transcript, a valid zip with a photo (opened with unzip and Python), a customer always gets only their own chat, signed out is refused, and the menu was checked in the browser. The admin export uses the same code with `&thread=` but wasn't clicked through, because admin sign-in needs the owner's 2FA phone.
- **Unread badge on the chat button (7 Dec 2026):** a red count with a pulse sits on top of the chat icon when the team has replied and the window is closed. It's counted on page load, on a new device, and live over the WebSocket. Opening the window clears it.
- **Sign-in box in the chat (7 Dec 2026):** the "Sign in" and "Create an account" buttons are stacked full-width. Side by side, "Create an account" wrapped onto two lines in the narrow panel, and Hindi and Gujarati labels are longer still.
- **Real-time over WebSocket (added 7 Dec 2026).** [server.mjs](server.mjs) runs Next.js and a WebSocket at `/ws/chat` on one port.
  - Sending still goes through the APIs above, so validation, rate limits, the assistant and notifications are unchanged. After saving, they call `publish()` in [lib/chat-bus.ts](lib/chat-bus.ts), and the server pushes the message to the customer's window and every admin console at once.
  - Typing indicators work both ways: the customer sees "GP •••" while staff type, and the admin sees "typing…" in the list and the conversation.
  - Access uses short signed tickets: `GET /api/chat/ticket` gives the visitor's own conversation (30 minutes) and `GET /api/admin/chat/ticket` gives every conversation to admins with 2FA (10 minutes). The server closes a socket when its ticket runs out, and the page reconnects with a fresh one.
  - The shared hook is [components/chat/useChatSocket.ts](components/chat/useChatSocket.ts). It reconnects with backoff, and falls back to the old polling while it's disconnected. The admin console shows "Live" or "Reconnecting…".
  - Run with `npm start`, not `npx next start`. Plain `next start` still works, but chat goes back to polling every few seconds.
  - **Hosting:** needs a host that runs a Node process and allows WebSockets (a VPS, Railway, Render, Fly.io, or Nginx in front with `proxy_set_header Upgrade`). Vercel can't run it.
  - Tested: the customer's message and the assistant's reply arrive on the admin socket instantly, and typing works both ways (seen in the browser). Customers never receive admin-only events, a forged ticket is refused, a logged-out request can't get an admin ticket, and an expired ticket closes with code 4001. Not tested: the admin console in a browser, because that needs the owner's 2FA phone. The test chats ("websocket test", "Do you ship to Pune?") are in the database and can be deleted from Admin → Chat.
- **Files and emoji in chat (added 7 Dec 2026).** Both the customer window and `/admin/chat` have a paperclip and a smiley button.
  - **Files:** photos (JPG, PNG, WebP) and PDFs, up to 3 per message, 5 MB each and 9 MB in total. You can pick files, paste a screenshot or drag files onto the chat. Files show as thumbnails or PDF cards before sending and inside messages.
  - Photos are re-drawn in the browser at up to 2000px before upload, which makes them smaller and removes the camera's hidden data, including GPS location.
  - The server checks each file's first bytes, not its name: an HTML page renamed `.jpg` is refused. Files are saved under random names in `uploads/chat/` (not public, not committed) by [lib/chat-files.ts](lib/chat-files.ts).
  - Files are served only by `GET /api/chat/file/{id}.{ext}`, to the visitor whose conversation holds the file, or to an admin with 2FA. Anyone else gets a 404. Photos open in the browser and PDFs download. Responses carry `nosniff` and a `sandbox` CSP, which [middleware.ts](middleware.ts) keeps for this path.
  - The file list travels in the message's `meta.files`, so the WebSocket carries it with no database change. A message can be files only, with no text.
  - When a customer sends a file, the assistant replies "Thanks, got it…" and passes the chat to the team, which shows as waiting with a bell alert. Uploads have their own limit: 15 per 10 minutes per IP.
  - Emoji: a grid of 40 (🙏 😊 👍 🥻 🪔 📦 🚚 …) that inserts at the cursor. Escape closes the grid before the chat.
  - Tested against a dev server:
    - Photo plus PDF upload works, and the owner can open both.
    - Another visitor, a logged-out request, the wrong extension and path tricks all get 404 or 403.
    - Disguised HTML gets 415, four files or a 6 MB file get 413, and an empty message gets 400.
    - A photo with no text, emoji in text, and a visitor calling the admin reply API (401) all behave correctly.
    - The test chats and files were deleted afterwards.
    - Not tested: sending from the admin console in a browser, which needs the owner's 2FA phone. It uses the same code as the customer side.
- **Chat needs an account (added 7 Dec 2026).** Signed-out visitors can open the chat and see the welcome, but not the quick options or the message box. In their place is a "Sign in to chat" card with **Sign in** and **Create an account** buttons, which bring the customer back to the same page afterwards. The text is in English, Hindi and Gujarati.
  - Enforced on the server, not just hidden:
    - `POST /api/chat` returns 401 "Please sign in or create an account to chat with us." for text, quick options and files alike, and nothing is saved.
    - `GET /api/chat` returns no messages and `signedIn: false`.
    - The WebSocket ticket isn't issued.
  - Conversations now belong to the account (`findUserThread` in [lib/chat.ts](lib/chat.ts)). A customer sees their chat on any device they sign in on. If someone else signs in on the same browser, they don't see the previous person's chat or files. A chat started before signing in is attached to the account.
  - Attachments open only for the account whose conversation holds them, or for admins.
  - The store layout passes `signedIn` to the widget, and the API reports it too, so the card appears if a session ends.
  - Older guest chats stay in Admin → Chat, read-only for those guests.
  - Tested with two throwaway customer accounts, deleted afterwards:
    - Signed out: all four routes refused, and no files were saved.
    - Signed in: history appears on a second device, and the ticket is issued.
    - Customer B on A's browser sees 0 of A's messages and gets 404 for A's photo, while A gets 200.
    - B's messages go into their own conversation.
    - The home page shows the sign-in card when signed out and the message box when signed in.

### Staff roles (added 7 Dec 2026)
- **Super Admin** can do everything, and is the only role that can manage staff and roles. The store owner's account (ADMIN_EMAIL) is Super Admin.
- Super Admins create **roles** at `/admin/roles`: a name, a description, and ticked sections (Dashboard, Orders, Returns, Coupons, Products, Categories, Customers, Live chat, Blog, Email & SMS, Languages, Security log).
- Starter roles: **Product Keeper** (products and categories), **Order Manager** (dashboard, orders, returns, customers and chat), and **Blog Editor** (blog). They can be edited or deleted. Super Admin is locked.
- **Adding staff** at `/admin/staff`: the person registers a normal account first, then a Super Admin adds them by email and picks a role. They must set up two-factor sign-in before the admin opens. Super Admins can change a role or remove access, which turns the person back into a customer and signs them out everywhere.
- Safeguards:
  - "Manage staff and roles" can't be ticked on any role, so a role can never grant itself more access.
  - You can't change or remove your own access, and there's always at least one Super Admin.
  - A role still held by staff can't be deleted.
- How it's enforced:
  - [lib/permissions.ts](lib/permissions.ts) holds the section list.
  - `requirePermission()` in [lib/auth.ts](lib/auth.ts) is called at the top of every admin page and every admin action.
  - `staffWith()` is used in the admin APIs: chat, the chat socket ticket, uploads, chat files and the notification bell.
  - The role is read from the database on every request, so changes apply on the next click.
  - The menu, Ctrl+K palette, sidebar badges and bell alerts only show what the role covers.
  - Opening a section you don't have takes you to your own first section.
- Database: `AdminRole`, and `User.adminRoleId`. On an existing database, run `npm run db:roles` once to create the starter roles and make the existing admin Super Admin. The seed does this too.

### Blog (added 7 Dec 2026)
- `/blog` is the "Journal": a large lead story plus a grid of posts. `/blog/{slug}` shows one post with its cover, reading time, author, tags and "More stories".
- The header, phone menu and footer link to it. The page text is in English, Hindi and Gujarati; the posts themselves are written in one language.
- Admin → Blog (`/admin/blog`) is for staff with the Blog permission, such as the Blog Editor:
  - List with All / Published / Drafts tabs.
  - Editor with title, web address, tags, summary, cover image upload, pictures inside the post, a Write/Preview toggle and a formatting guide.
  - Save draft, Publish, Update, Unpublish, and Delete with a confirmation step.
- Formatting is simple: `## heading`, `**bold**`, `*italic*`, `[link](https://…)`, `- list`, `1. list`, `> quote` and `![caption](image)`.
- [components/blog/BlogBody.tsx](components/blog/BlogBody.tsx) turns this into page elements, never raw HTML. A `<script>` in a post shows as text, and `javascript:` links are dropped. Links can only go to https, mailto or the site's own pages.
- Drafts are never public. Database: `BlogPost`.

### Shipping and international orders (added 7 Dec 2026)
- **Admin → Shipping** (`/admin/shipping`, in the Sales group) needs the new **Shipping** permission. Super Admins have it; give it to other roles under Roles.
- The page has three summary boxes: how many countries you deliver to, India's terms, and orders from abroad.
- Each **zone** is a group of countries with:
  - a charge for the first piece and an extra charge for each further piece;
  - an optional "free above ₹X", based on the bag total before coupons;
  - delivery time in days (quickest and longest);
  - a cash-on-delivery switch, and an on/off switch.
- A country can only be in one zone. A zone can use "Every other country" to cover everything not listed elsewhere; India always needs its own zone.
- **Starting zones:**

  | Zone | Status | Charge |
  |---|---|---|
  | India | On | Free, cash on delivery |
  | Gulf countries | **Off** | Example charges |
  | USA, UK & Canada | **Off** | Example charges |
  | Rest of the world | **Off** | Example charges |

  To start selling abroad, set your real prices and press "Switch on". On another database, run `npm run db:shipping` (the seed does this too).
- **Checkout** has a Country list built from the zones that are on. The country is picked automatically, and the customer can change it. It tries, in order: the customer's last order, the visitor's country (Cloudflare's `CF-IPCountry` header, once the site runs behind Cloudflare), and the currency they chose (USD → USA, GBP → UK, AED → UAE, CAD → Canada, AUD → Australia). Otherwise it's India. The zone's charge is added straight away. Outside India:
  - The address takes a postal code and an optional region, and the phone takes an international number (+ country code).
  - The summary shows the charge, the delivery time, and "Add ₹X more for free delivery".
  - The payment method is **"Pay by secure payment link"**: the order is placed, and your team emails a card payment link. On the admin order page, an unpaid order like this shows a reminder to send the link and mark it Paid before shipping.
  - The SMS mobile-number code and customer SMS apply to Indian numbers only, so customers abroad get email.
- **Checks when an order is placed:** the server recalculates the charge from the database and refuses the order if:
  - the zone is off;
  - the payment method isn't allowed there;
  - the charge changed after the customer saw it. The customer is told to check the new total.
- **Files:** pure sums in [lib/shipping-rates.ts](lib/shipping-rates.ts) (shared by checkout and server) and database loading in [lib/shipping-zones.ts](lib/shipping-zones.ts). [lib/shipping.ts](lib/shipping.ts) is the older courier-tracking code.
- **Database:** `ShippingZone`, plus `Order.country` and `Order.shippingZone`.

### Bundles, grouped products and automatic offers (added 7 Dec 2026)
**Product types:** the product editor has a "Product type" choice.
- **Single product:** works as before.
- **Bundle:** for example saree + 2 dupattas sold as one item at its own price. You pick the parts and their quantities, and the editor shows the "bought separately" total. Putting that total as MRP shows customers the saving.
  - A bundle has no stock of its own. Its stock is how many complete sets the parts allow.
  - Buying a bundle takes each part from stock. Cancelling or returning it puts the parts back.
  - The product page lists "What's in the set" with the separate price struck through, and shop cards show a "Set" tag.
- **Grouped product:** one page listing several products, each with its own price and Add to bag button.
  - The group itself can't go in the bag.
  - It shows "From" the cheapest product, and its stock is the total of its products' stock.

**Rules:**
- Bundles and groups can only contain single products.
- A product that is inside a bundle or group can't become one itself.
- The stock of a bundle or group can't be typed in by hand. It's recalculated whenever a part's stock or price changes: orders, cancellations, returns, quick stock, editing, hiding or deleting a part.

**Admin → Offers** (`/admin/offers`, Sales group; uses the "Coupons & offers" permission). These are automatic deals, with no code needed:
- **Buy X, get Y:** buy 1 get 1 free, buy 2 get 1 at 50% off, and so on. Pieces are sorted by price, and in each group the cheapest ones are discounted.
- **Quantity discount:** a percentage off when buying N or more pieces.
- **Spend & save:** a percentage or rupee amount off once the bag reaches an amount.

Each offer can cover everything, one category or one product. It also has optional start and end dates, Pause and Delete, and a "show on product pages" switch. The editor shows a live preview of the customer wording, and the list shows how many orders used each offer and how much customers saved.

**How offers apply:**
- If several apply, the one that saves most is used. Coupons can still be added on top, but together they never take more than the bag is worth.
- Product pages advertise offers with an "Offer" tag. The bag and checkout show the offer line. Orders store the offer name and amount, so deleting an offer doesn't change past orders.
- Admin and customer order pages and the order email show the offer.
- If an offer changes after the customer sees the total, the order is refused and the customer is asked to check the new total.

**Files and database:**
- Pricing rules: [lib/offers.ts](lib/offers.ts). Loading offers: [lib/offers-db.ts](lib/offers-db.ts). Bundle and group stock: [lib/bundles.ts](lib/bundles.ts).
- Database: `Product.type`, `ProductLink`, `Offer`, and `Order.offerDiscount`, `offerId`, `offerName`.

### Returns and refunds: checked and fixed (7 Dec 2026)
I went through the whole return and refund flow and fixed these problems:
1. **Return status could jump anywhere.** A refunded return could be set back to "Requested", and a rejected one re-opened. Now only these moves are allowed: Requested → Approved or Rejected → Received → Refunded (Approved → Refunded is also allowed). Refunded and Rejected are final. The admin dropdown only offers the allowed next steps, and the server checks the same rule.
2. **Part refunds marked the whole order "Refunded".** There is now a **Partly refunded** payment status. A refund below the order total sets it; a full refund sets "Refunded". A refund that's already done can't have its amount changed afterwards; its reference and note can still be edited.
3. **Refunds were possible on orders never paid**, such as a delivered cash-on-delivery order not marked Paid. Now the admin is told to mark the order Paid first.
4. **Cancelling a paid order from the admin left no refund record**, so the money owed was easy to forget. Now it creates an approved "cancellation refund" under Returns, as a customer cancellation already did. A cancellation refund can only be marked Refunded, not rejected.
5. **Re-opening a cancelled order could push stock below zero.** Now it only re-opens if the stock is still there, and it drops the refund owed. An order whose cancellation was already refunded can't be re-opened.
6. **Dashboard revenue counted refunded money.** Revenue and average order value are now net of refunds.

These were already working: customer cancellation before shipping, the 7-day return window, one open request per order, refunds capped at the order total, items put back in stock once, bundle parts put back, and the customer emails at each step.

Refunds themselves are still paid by hand (UPI or bank transfer). The admin records the amount and UTR, and the customer sees them on their order page.

### Payments: Admin → Payments and Razorpay (added 7 Dec 2026)
A new admin page, **Admin → Payments** (`/admin/payments`), manages how customers can pay. It needs the new **Payments** permission (Super Admins have it; add it to other roles in Admin → Roles if needed).

- **Each method can be switched on or off:** Razorpay (online), UPI / bank transfer, Cash on delivery and Payment link (abroad). Each can also be limited to a minimum or maximum order total (for example, cash on delivery only up to ₹25,000). Checkout only shows what's allowed for the destination and the total, and the server checks it again when the order is placed.
- **UPI:** enter the shop's UPI ID and payee name. After ordering, customers see the ID, a QR code and a button that opens their UPI app with the amount and order number filled in (also on their order page until it's paid). Without an ID it works as before: details are sent by phone.
- **Razorpay:** paste the key id, key secret and webhook secret. The secrets are encrypted with `AUTH_SECRET` and never shown again. Keys are tried against Razorpay before they're saved, and **Test connection** checks them any time. **Only Super Admins can change the keys**, because the keys decide whose account the money goes to. Optionally offer it abroad too (international cards must be on in the Razorpay account).
- **How an online payment works:** the order is saved first (stock held, payment Unpaid), then Razorpay's payment window opens. When it reports success, the server checks Razorpay's signature and marks the order **Paid** (it records the payment id and time). The webhook `/api/webhooks/razorpay` (events `payment.captured` and `order.paid`, signed with the webhook secret, amount checked) does the same if the customer's browser closes too soon. If the customer closes the window, the order stays Unpaid and they can **Pay now** from their order page. The Payments page lists online orders still waiting for payment.
- The admin order page shows the Razorpay payment id with a link to it in the Razorpay dashboard.
- **With nothing saved, the shop behaves exactly as before:** COD, UPI and payment link on, Razorpay off.

**Tested:** typecheck and production build pass (41/41 pages). The full store test (`npm run test:e2e`) passed 146/146 with these changes, including 12 checkout attempts (COD and UPI in India, the payment link abroad, COD and UPI refused abroad, changed quotes, coupons and offers). Razorpay itself has not been tried yet: that needs real test keys. The admin page has not been opened in a browser yet (admin sign-in needs the owner's 2FA phone).

**Not done yet:** refunds of online payments are not sent through the Razorpay API. Issue them in the Razorpay dashboard and record them under Returns as usual. Unpaid online orders are not cancelled automatically; cancel them by hand to release the stock.

**Files and database:** rules shared with checkout in [lib/payments.ts](lib/payments.ts); settings, Razorpay API, signatures and UPI QR in [lib/payment-gateways.ts](lib/payment-gateways.ts); admin in [app/admin/payments/](app/admin/payments/) and [components/admin/PaymentForms.tsx](components/admin/PaymentForms.tsx); customer payment in [app/(store)/checkout/payment.ts](app/(store)/checkout/payment.ts) and [components/store/OnlinePay.tsx](components/store/OnlinePay.tsx); webhook in [app/api/webhooks/razorpay/route.ts](app/api/webhooks/razorpay/route.ts). The CSP in [middleware.ts](middleware.ts) allows Razorpay's window (`frame-src`, `connect-src`). Database: a new `PaymentMethod` table, and `Order.gatewayOrderId`, `gatewayPaymentId`, `paidAt`. Customer text is in [lib/i18n/dict/payments.ts](lib/i18n/dict/payments.ts) (English, Hindi, Gujarati).

**To go live with Razorpay:** run `npm run db:push` (it only adds things). In the Razorpay dashboard, create API keys and a webhook pointing at `https://<your domain>/api/webhooks/razorpay`. Paste all three values in Admin → Payments, press Test connection, and switch Razorpay on. Try one payment with test keys (`rzp_test_…`) before switching to live keys.

### UI/UX task list (8 Dec 2026)
**Done:**
- **Fonts:** headings in **Cormorant Garamond** (500/600/700 + italic), and body text in **Mukta Vaani** (Latin + Gujarati), via next/font. This replaces Fraunces + Hind Vadodara; the user chose it.
  - Cormorant's lowercase is small, so English headings use `font-size-adjust: ex-height 0.45` in [app/globals.css](app/globals.css). That makes them read about 12% larger without changing every size; the home hero reads about 76px.
  - Hindi and Gujarati pages keep their own heading fonts at normal size. Body text stays 16px with a 1.65 line height.
- **Clean foreign prices** ([lib/i18n/index.ts](lib/i18n/index.ts) `cleanPrice`). Rupees are what's charged; other currencies are estimates and round up:
  - under 100: to a whole number ($29.40 → $30);
  - 100–999: to the next price ending in 9 ($254 → $259);
  - 1,000 and up: to the next 10 ($2,183 → $2,190).
- **No storefront text under 12px:** the last 18 places (chat, bag badge, currency list, order progress, filters, checkout steps) are now 12px. Sale badges were already 12–13px.
- **Product cards** show "Authenticity certificate" and "Easy 7-day returns" under the price. Product pages already had both.
- **Footer:**
  - A "Visit us" address (new `STORE_ADDRESS` in `.env`, which opens in Google Maps).
  - "We accept" and "We ship with" badges built from Admin → Payments and Admin → Shipping, so they're always true. They're plain text, not copied brand logos.
  - The bottom bar keeps clear of the floating chat button.
  - The newsletter form was tested: it saves once, ignores repeats and rejects bad addresses.
- **Phones (375px), checked with phone emulation:**
  - The page never scrolls sideways.
  - The header shows menu, logo (now kept on one line), search and bag.
  - The hero hint reads "Touch and drag across the silk".
  - The chat and WhatsApp buttons are smaller on phones.
- **Product photos:** the admin product editor asks for 3 photos in order: 1 full drape (cover), 2 weave close-up (shown on card hover), 3 pallu. It labels those slots and warns when photos are missing, and the product list shows "0/3 photos" badges.

**Already in place from earlier work:** second image on hover and quick "Add to bag", item counts on craft tiles, the "more on the loom" tile for small categories, the touch version of the hero hint, teal #1F5C5A accents with gold only on dark maroon (#9A6514 on cream), and Admin visible only to admins.

**Needs the owner:**
1. **Real photos:** all 12 live products have none yet. Upload at least 3 each in Admin → Products.
2. **Contact details in `.env`:** `STORE_WHATSAPP` (digits with 91, e.g. 9198…, which also turns on the green WhatsApp button), `STORE_PHONE`, `STORE_INSTAGRAM`, `STORE_EMAIL` and `STORE_ADDRESS`. Each footer link appears once its value is set. Restart the server after editing `.env`.

### Security
Firewall, rate limits, CSRF check, CSP nonce, account lockout, 2FA, an audit log and magic-byte checks on image uploads. Details are in the README.

### Full store test, `npm run test:e2e` (added 7 Dec 2026)
- [scripts/e2e-store-test.mjs](scripts/e2e-store-test.mjs) runs **146 checks**. It submits the real forms the way a browser without JavaScript does, against a dev server on :3001 with email and SMS switched off. The command is at the top of the file.
- Last run: **146 checks, all passing** after fixing a test-only count. It covers:
  - All store pages.
  - Admin: category create and rename; product create, edit, discount badge and quick stock; coupon create; a used coupon can only be paused.
  - Checkout with a 10% coupon: totals, stock taken off and coupon use counted. A second use is refused.
  - Order handling: confirm and mark paid, shipment and tracking number, the "delivered" event, and the customer's timeline.
  - Return requested, approved, received, then refunded with the stock put back.
  - Refund edge cases:
    - Full refund marks the order paid-back. A refunded return can't move back.
    - Can't refund before approving, or more than the total.
    - A part refund gives "partly refunded", and a finished refund's amount is locked.
    - No refund on an unpaid order. Rejected returns stay rejected.
    - The shop cancelling a paid order records the refund owed and restocks; that refund can't be rejected.
    - Re-opening takes the stock again and drops the refund owed. A refunded cancellation can't be re-opened.
    - Re-opening with no stock left is refused.
  - Shipping: create a zone, refuse a country already in another zone, and place an order from Japan by payment link, checking the charge, country, phone, stock and email with no SMS. COD, UPI and an outdated charge are refused abroad. Then edit the zone, switch it off (Japan disappears from checkout), delete it, and check India still needs a 6-digit PIN code.
  - Bundles, groups and offers:
    - Create a bundle (stock from its parts) and a group ("From" price, total stock). A one-piece bundle is refused.
    - Bundle and group pages work.
    - Create a BOGO offer (and a bad offer is refused), and see it advertised.
    - The group itself can't be bought, and an outdated offer total is refused.
    - Order a bundle plus 2 dupattas with BOGO: ₹23,000 − ₹4,000 = ₹19,000, with the parts taken from stock and the group recalculated.
    - Cancelling puts the parts back.
    - Pause, edit and delete the offer; the order keeps its offer record.
  - Roles: create a role, edit sections, add staff, and the 2FA requirement. The Product Keeper is blocked from 7 other sections and a replayed order form, and sees no order or chat alerts. The Blog Editor drafts, publishes and unpublishes, can't make staff, and script and `javascript:` content is neutralised.
  - Super Admin safeguards, and removed staff being signed out.
- All test records are deleted afterwards. The security log keeps its "QA" entries, as a log should.
- Note: an older test customer, `qa.customer@example.test`, with 2 orders from 3–4 Dec is still in the database from earlier testing. Delete it from the database if you don't want it.

---

## 3. Last round: testing and fixes

**Tested end to end in Gujarati, all passing:**
- Sign-in.
- Checkout with coupon WELCOME10 (₹48,500 became ₹45,500), a cash-on-delivery order and the confirmation page.
- `/track` and the account order page.
- Chat replies in Gujarati: order lookup, returns and shipping.
- Switching to Hindi and USD with an item in the bag: the page, the prices and the bag all updated.

**Bugs fixed in that round:**
1. Past order lines showed the English product name, because orders save the name at purchase time. Fixed with `localizeOrderItems` in [lib/i18n/server.ts](lib/i18n/server.ts), used on the account and order-detail pages.
2. Indian state names in the checkout dropdown and on order addresses were English only. 23 `state.<Name>` keys were added in en, hi and gu ([lib/i18n/dict/checkout.ts](lib/i18n/dict/checkout.ts)). The value saved with the order is still the English name.
3. The order-detail page had no browser-tab title. Added `orders.pageTitle` ([lib/i18n/dict/orders.ts](lib/i18n/dict/orders.ts)).
4. Product artwork changed with the language because it was generated from the translated name. `ProductImage` now takes `seed={product.slug}`, and every place that uses it passes the slug.

**Shop grid fix (4 Dec 2026):** after a filter, sort or column switch on `/shop`, some product cards stayed invisible and left blank gaps. The cause was in the scroll animation: React reuses the same cards in a new order, but the card's "reveal when scrolled to" position was not re-measured. [components/motion/MotionRoot.tsx](components/motion/MotionRoot.tsx) now re-measures after every page change, ignoring counter ticks. It also re-measures when the page height changes, through a ResizeObserver. Tested by sorting (discount, then new) and by the price filter while scrolled down: no hidden cards.

**Text that stays in English on purpose:** reviewer names and cities, courier names (Delhivery, Blue Dart, India Post), authenticator app names, the customer's own address and email, and currency symbols.

---

## 4. Still open

| # | Item | What to do |
|---|---|---|
| 1 | **Bigilla font is not installed** | The user has to supply the font files (licensed). Create `app/fonts/bigilla/`, put the `.woff2` files in it, and load them with `next/font/local` in [app/layout.tsx](app/layout.tsx). Then point `--font-display` in [app/globals.css](app/globals.css) at it, keeping the Devanagari and Gujarati fallbacks after it. |
| 2 | **Admin → Languages not checked in a browser** | It type-checks and builds, but the admin's 2FA was reset, so I couldn't sign in. Sign in as admin, set up 2FA, then test: add a language, translate a few strings and a product, enable it, and switch to it on the store. |
| 3 | **Test data to delete** | Test customer `qa.customer@example.test` and order `GP261203-2B059C`, with one item still in that customer's bag. The seed also adds 24 demo orders for `demo.customer@example.com`. Remove all of these before launch. |
| 4 | Language cookie changed unexpectedly | During testing, `gp_prefs` switched to English without anyone using the picker. The app only writes it when someone chooses a language, so it was probably another session sharing the same Chrome profile. Not confirmed. If you see it again, investigate. |
| 5c | **Turn on real email and SMS** | `.env` is already set for Gmail and Fast2SMS. Only three values are left empty: `SMTP_USER` (Gmail address), `SMTP_PASS` (Gmail App Password) and `FAST2SMS_API_KEY`. Fill them, restart the server, then press "Send a test" on Admin → Email & SMS. That page names any value still missing. Until then, messages are logged, not sent. |
| 5b | Check the new admin screens in a browser | Sign in as admin and go through the dashboard, sidebar collapse, Ctrl K search, the phone menu and each admin page. Not done yet because admin sign-in needs the owner's 2FA phone. |
| 5a | Client sign-off on the new opening and animations | Show the client the opening on a fresh visit (private window). If they want it shorter or longer, see the timing note in section 2. |
| 5 | Placeholder content | The marketing copy (testimonials, "40+ weaver families", certifications) is placeholder text. Replace it with real content. |
| 5d | Client IP header is trusted | Rate limits use the first `X-Forwarded-For` address ([lib/auth.ts](lib/auth.ts) `getClientIp`). Behind Cloudflare or nginx that's right, but if the server is ever reachable directly, someone could fake the header to get around the per-IP limits. When going live, read the address only from the proxy (e.g. Cloudflare's `CF-Connecting-IP`), or block direct access to the server. |
| 5e | **Audit follow-ups for the owner** | (a) Fill `STORE_PHONE`, `STORE_WHATSAPP`, `STORE_INSTAGRAM`, `STORE_EMAIL` in `.env` and restart: footer contacts and the WhatsApp button appear. (b) "Authenticity certificate" is now promised on every product page: confirm that's true, or change `trust.cert*` in core.ts. (c) Upload real product photos (2 per product gives the hover swap). (d) Newsletter sign-ups are stored in the `Subscriber` table, but there is no admin screen or email sending for them yet. (e) Not done: per-collection accent colours (audit tip). |
| 6 | Go-live items | Postgres, HTTPS and Cloudflare, Redis for rate limits if there's more than one server, S3 or Cloudinary for uploads. Razorpay is built in (Admin → Payments); it only needs live keys and the webhook set up. See "Before going live" in the README. |

---

## 5. How to add a new language (admin)

1. Go to **Admin → Languages** and add the language: code (for example `mr`), English name, native name, text direction, and whether it uses Latin script.
2. Open the language and translate the interface strings. Untranslated strings fall back to English. You can also export the JSON, translate it elsewhere, and import it back.
3. Translate product, category and coupon content in the content section.
4. **Enable** the language. It then appears in the store's language picker within about a minute (translations are cached for 60 seconds, and saving in admin refreshes the cache straight away).

For a script other than Latin, Devanagari or Gujarati, add a matching Noto font in [app/layout.tsx](app/layout.tsx) so the text doesn't fall back to a system font.

---

## 6. Working rule: after every task

When a task is finished:
1. Update this file: what was done, what was tested, and anything still open.
2. Commit and push to `main` on GitHub.

Never commit `.env`, the database or uploaded images. `.gitignore` already excludes them, so check `git status` before committing anything new.

## 7. Tips for the next developer

- **Restarting the production server on Windows:** stopping the server (`npm start` / `npx next start`) can leave the node process running, which causes `EADDRINUSE` on port 3000. Kill it in PowerShell:
  ```powershell
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*server.mjs*" -or $_.CommandLine -like "*next*start*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  ```
  Then run `npm run build` and `npm start`.
- **New text in the interface:** add the key in English, Hindi and Gujarati in the right file under [lib/i18n/dict/](lib/i18n/dict/). Read it with `const t = await getT()` on the server, or the prefs context in client components.
- **New product fields shown to customers:** pass the records through `localizeProducts` (or `localizeCategories` / `localizeCoupons`) from [lib/prefs.ts](lib/prefs.ts). The fields that can be translated are listed in `CONTENT_FIELDS` in [lib/i18n/server.ts](lib/i18n/server.ts).
- **Server-side prices:** prices and stock always come from the database, never from the browser.
- **Never commit `.env`.** It holds `AUTH_SECRET` and the admin password.
