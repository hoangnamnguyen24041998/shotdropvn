---
name: mobile-shipframe
description: >-
  Capture raw screenshots from ShotDropVN Mobile (Android USB/emulator, iOS Simulator,
  or iPhone via cable) and turn them into polished App Store & Google Play promotional
  screenshot sets like ShipFrame (getshipframe.com/#how): 6 curated themes, *highlighted*
  headlines, realistic flat & 3D tilted iPhone/Android/Duo device frames, floating badges,
  interactive Before/After preview, and one-command flat RGB PNG (no alpha) export across
  all store dimensions bundled into a ZIP. Use when asked to capture mobile screenshots,
  create App Store / Google Play visuals, or export marketing screenshots for mobile.
---

# Mobile ShipFrame — Capture, Frame & Export Store Screenshots

Local, zero-Figma, privacy-first workflow inspired by [ShipFrame](https://getshipframe.com/#how) tailored for **ShotDropVN Mobile** (`mobile/`): capture real device screens, apply curated themes & device mockups, preview Before/After, and export **flat RGB PNGs (no alpha channel)** for every App Store & Google Play size in one ZIP.

## Prerequisites

- macOS with Xcode Command Line Tools (`swiftc`, `sips`, `zip`) and Node.js 18+.
- For live capture: `adb` (Android USB/emulator) or `xcrun simctl` (iOS Simulator).
- Zero external npm packages, zero cloud uploads — everything renders locally on-device using native macOS CoreGraphics + CoreText (SF Pro Vietnamese) + CoreImage (3D perspective).

## Quick Workflow (4 Steps)

### 1. Capture Raw Mobile Screenshots

Capture directly from a connected Android phone (USB), iOS Simulator, or import existing captures:

```bash
# Auto-detect connected Android device or booted iOS Simulator
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --name 01-qr-live --clean-statusbar

# Capture all ShotDropVN screens one by one with clean 09:41 / 100% status bar
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --name 02-otg-tether
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --name 03-wifi-ftp
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --name 04-uploaded-grid
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --name 05-connection-guide
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --name 06-pro-sepay

# Restore status bar when finished
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --restore-statusbar

# Or import existing raw PNGs from any directory
node .agents/skills/mobile-shipframe/scripts/capture-mobile.mjs --import /path/to/raw-screens
```

Raw screenshots are stored in `marketing/screenshots/raw/` by default.

> **iPhone over USB cable:** If capturing from a physical iPhone (no booted Simulator), either press Side + Volume Up on the iPhone and AirDrop/copy to `marketing/screenshots/raw/`, or use Xcode → Window → Devices and Simulators → Take Screenshot, then pass `--import`.

### 2. Choose Theme & Customize Slides (`slides.json`)

Start from the ShotDropVN preset template [shotdropvn-slides.json](./templates/shotdropvn-slides.json) or copy it to `marketing/screenshots/slides.json` and customize:

- **Themes**: `editorial-light` (ShotDropVN `#F7F7F5` + `#16A34A`), `studio-dark`, `emerald-pro`, `warm-film`, `midnight-indigo`, `sunset-coral`. See [themes-and-layouts.md](./references/themes-and-layouts.md).
- **Highlighted Keywords**: Wrap any word/phrase in `*asterisks*` inside `headline` (e.g., `"Giao ảnh sự kiện qua *mã QR* tức thì"`) to highlight it in the theme's accent color.
- **Layouts**: `hero-center`, `tilt-left`, `tilt-right`, `duo-overlap`, `bottom-caption`, `panoramic-left`, `panoramic-right`.
- **Device Frames**: `iphone-titanium-black`, `iphone-natural-titanium`, `iphone-silver`, `android-obsidian`, `android-silver` (auto-adapts bezel proportions on iPad/Android Tablet exports).

### 3. Render & Export Store-Ready Flat RGB PNGs + ZIP

```bash
# Export default App Store + Google Play core sizes (iPhone 6.9", iPhone 6.5", Android Phone) + preview.html + ZIP
node .agents/skills/mobile-shipframe/scripts/shipframe-export.mjs \
  --config .agents/skills/mobile-shipframe/templates/shotdropvn-slides.json \
  --out marketing/screenshots/export

# Export Web Hero (1920×1200 browser frames) + preview.html + ZIP
node .agents/skills/mobile-shipframe/scripts/shipframe-export.mjs \
  --config .agents/skills/mobile-shipframe/templates/shotdropvn-web-slides.json \
  --sizes web \
  --out marketing/screenshots/export-web

# Export Desktop Studio & Mac App Store (1920×1200 + 2880×1800 macOS Tauri window frames) + preview.html + ZIP
node .agents/skills/mobile-shipframe/scripts/shipframe-export.mjs \
  --config .agents/skills/mobile-shipframe/templates/shotdropvn-desktop-slides.json \
  --sizes desktop \
  --out marketing/screenshots/export-desktop

# Export ALL 7 mobile store + social sizes at once with theme override
node .agents/skills/mobile-shipframe/scripts/shipframe-export.mjs \
  --config .agents/skills/mobile-shipframe/templates/shotdropvn-slides.json \
  --sizes all \
  --theme studio-dark \
  --out marketing/screenshots/export
```

See [store-sizes.md](./references/store-sizes.md) for all supported store presets (`iphone-6.9`, `iphone-6.5`, `iphone-5.5`, `ipad-13`, `android-phone`, `android-tablet`, `social-carousel`, `web-hero`, `desktop-studio`, `mac-app-store`).

### 4. Verify & Visually Inspect

1. `shipframe-export.mjs` automatically validates every exported PNG with `sips` to verify:
   - Exact `pixelWidth × pixelHeight` matching App Store Connect / Google Play specs.
   - `hasAlpha: no` (flat 24-bit RGB PNG — prevents App Store Connect transparency rejections).
2. Inspect at least 2–3 rendered PNGs directly with `read_file` to confirm Vietnamese diacritics, text wrapping, contrast, framing, and shadow balance look crisp.
3. Open `marketing/screenshots/export/preview.html` for an interactive **Before / After** slider (raw capture vs framed marketing slide) and full multi-size overview, and deliver `shotdropvn-store-screenshots.zip`.
