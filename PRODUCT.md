# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

Applies to `mobile/` (React Native / Expo, iOS + Android). One ShotDropVN identity that respects each OS's native conventions: iOS uses WidgetKit widgets and Live Activities (Lock Screen + Dynamic Island); Android uses Material patterns, home-screen App Widgets and ongoing notifications. `desktop/` (Tauri macOS) and `web/` (Next.js guest gallery) are `web` surfaces.

## Users

- **Primary:** Event and studio photographers in Vietnam, working on site with a Canon camera tethered to a phone via USB OTG or Wi-Fi FTP. They hand photos to guests the moment they're taken, through one QR code.
- **Team mode:** Groups of 2+ photographers shooting the same event. One person (the Host) opens the session QR, and the others join with a team code to upload into that same QR.
- **Secondary (web, no install):** Guests, models and event organisers who scan the QR to view and download photos live.

## Product Purpose

Live Photo Delivery. Photographers no longer wait until the shoot ends to pull the memory card and send links by hand: every new JPEG from the camera or phone is uploaded to the cloud and appears immediately in the album behind the session QR that guests scan. Success means guests receive photos during the event, and the photographer never has to stop shooting to manage the tool.

## Positioning

Direct phone-to-camera tethering (Canon PTP/MTP over USB OTG, a built-in Wi-Fi FTP receiver on the phone), live upload into one QR that stays the same for the whole session, multi-photographer Team join by code, and a card-vs-cloud reconciliation sync that re-uploads missed frames when the network drops.

## Operating Context

- Used mid-shoot, often one-handed, in crowded venues with unreliable mobile data. The phone is usually cabled to the camera or sitting in a rig.
- The QR is shown directly on the phone screen for guests to scan, or the link is shared via Zalo / Messenger.
- Session lifecycle: create (or auto-create on the first photo) → upload continuously → optional Team join → end session (cloud data wiped).
- Desktop companion app for 2-way sync to Lightroom / Capture One folders.

## Capabilities and Constraints

- Login required before any feature: picking photos, OTG, Wi-Fi FTP, Team join, sessions.
- Plans: **Free** (QR sharing, no session counting/management) and **Pro** (100.000đ/month via SePay VietQR: up to 20 parallel QR sessions, session switcher, auto-end scheduling, unlimited photos, Desktop sync).
- Backend: Supabase (Postgres + Storage + Realtime). Team sessions use `session_members`, plus `join_session_by_code`, `leave_joined_session` and `get_session_team_count`.
- Terminology (Vietnamese UI): *Phiên* (session), *mã QR*, *mã Team / mã phiên* (join code), *Host*, *OTG*, *Wi-Fi FTP*, *Gói Free / Gói Pro*.
- Core logic is ported to Rust with `rust-anything` (verified parity), and the JS fallback is preserved.

## Brand Commitments

- Name: **ShotDropVN** (app display name "ShotDropVN"). Vietnamese-first UI copy.
- Existing app icons and splash in `mobile/assets/`.

## Evidence on Hand

- Product screenshots: `docs/screenshots/` (mobile, web, desktop sets) and ShipFrame marketing exports.
- No customer testimonials, usage metrics or press exist; do not fabricate them.

## Product Principles

1. Never interrupt the shoot: status at a glance, with actions reachable in one tap.
2. The QR is the product. It must always be fast to show, scan and share, including from outside the app (widget, Live Activity, notification).
3. Trust over flash: clear sync state, honest error and retry states, no silent data loss.
4. Team-safe by default: collaborators can leave without deleting the Host's photos.
5. Native where it matters: widgets, notifications and navigation follow each OS.

## Accessibility & Inclusion

- Respect system Reduce Motion (already honoured in the app) and dynamic type where feasible.
- High-contrast status colours, readable outdoors in bright light, in both light and dark themes.
