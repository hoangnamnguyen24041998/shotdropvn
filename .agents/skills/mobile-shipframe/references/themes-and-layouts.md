# Themes, Device Frames & Layout Reference

## Curated Themes (`--theme`)

| Theme ID | Visual Direction | Background | Accent | Best For |
|----------|------------------|------------|--------|----------|
| `editorial-light` | ShotDropVN Studio signature warm paper + emerald live dot | `#F7F7F5` → `#EEF4F0` | `#16A34A` | Default App Store listing (matches ShotDropVN light UI) |
| `studio-dark` | Deep OLED obsidian with emerald studio rim light | `#0B0C0E` → `#111815` | `#22C55E` | High-contrast pro photography / camera tether focus |
| `emerald-pro` | Bold deep emerald-forest gradient with crisp white copy | `#06281E` → `#0D4A36` | `#4ADE80` | Feature announcement & Pro plan slides |
| `warm-film` | Warm cream analog film paper + rich charcoal ink | `#FAF6EF` → `#F1E8DA` | `#D97706` | Wedding & portrait photography showcases |
| `midnight-indigo` | Sleek studio slate-indigo with electric cyan-indigo glow | `#0B1021` → `#151E3F` | `#6366F1` | Tech / workflow & desktop sync slides |
| `sunset-coral` | Soft editorial blush-ivory with vivid coral accent | `#FFF7F5` → `#FDEBE6` | `#E11D48` | Social media & consumer event delivery slides |

You can also override colors per-deck or per-slide in `slides.json` using `customColors` (`bgTop`, `bgBottom`, `accent`, `textPrimary`, `textSecondary`, `glowPrimary`, `glowSecondary`).

## Headline `*Highlight*` Syntax

Wrap key phrases in `*asterisks*` inside `headline` to emphasize them in the theme's accent color:

```json
"headline": "Giao ảnh sự kiện qua *mã QR* tức thì"
```

## Layouts (`slide.layout`)

| Layout | Description |
|--------|-------------|
| `hero-center` | Eyebrow pill + headline + subtitle + chips above; large centered device emerging cleanly from bottom edge |
| `tilt-left` | Editorial 3D perspective phone angled slightly toward the right (`-7°` yaw), great for opening hero or workflow steps |
| `tilt-right` | Mirrored 3D perspective phone angled slightly toward the left (`+7°` yaw), pairs naturally after `tilt-left` |
| `duo-overlap` | Two overlapping device frames (`screenshot` in foreground, `secondaryScreenshot` angled behind) |
| `bottom-caption` | Device frame anchored in upper area with headline & feature chips pinned cleanly at the bottom |
| `panoramic-left` / `panoramic-right` | Device shifted toward the shared edge with a continuous ambient glow bridging two adjacent slides |

## Device Frame Finishes (`slide.device`)

- `iphone-titanium-black` (default for iOS sizes)
- `iphone-natural-titanium`
- `iphone-silver`
- `android-obsidian` (default for Android sizes)
- `android-silver`

Set `"device": "auto"` to automatically select `iphone-titanium-black` on iOS presets and `android-obsidian` on Android presets!

## High-Converting Slide Story Formula (6 Slides)

1. **Hero Hook**: Core value prop (`Giao ảnh sự kiện qua *mã QR* tức thì`) + Live QR Deck screen.
2. **Camera Tether (OTG)**: Instant cable transfer (`Cắm cáp *USB OTG* chụp là lên Web`) + OTG console screen.
3. **Wireless Freedom (Wi-Fi FTP)**: Zero-cable Canon FTP (`Kết nối *Wi-Fi FTP* không cần dây`) + Wi-Fi console screen.
4. **Live Gallery & Selection**: Curated uploads (`Quản lý & chọn lọc *ảnh gốc* cực nhanh`) + Uploaded photo grid screen.
5. **Guided Setup**: Zero-friction onboarding (`Hướng dẫn *Canon* từng dòng máy`) + Connection Guide sheet.
6. **Pro Scale / Duo**: Multi-session + SePay Pro (`*20 phiên QR* song song & Desktop Sync`) + `duo-overlap` showcase.
