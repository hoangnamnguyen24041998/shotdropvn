# App Store & Google Play Screenshot Sizes

All sizes exported by `mobile-shipframe` are **flat 24-bit RGB PNGs (`hasAlpha: no`)** to comply strictly with Apple App Store Connect and Google Play Console ingestion checks (zero alpha-channel rejection errors).

## Supported Presets (`--sizes`)

| Preset ID | Platform | Dimensions (px) | Aspect | Notes |
|-----------|----------|-----------------|--------|-------|
| `iphone-6.9` | App Store (iPhone 6.9″) | `1320 × 2868` | ~9:19.5 | Primary required iPhone size (iPhone 16 Pro Max) |
| `iphone-6.5` | App Store (iPhone 6.5″) | `1284 × 2778` | ~9:19.5 | Secondary iPhone size (iPhone 14/15 Plus) |
| `iphone-5.5` | App Store (iPhone 5.5″) | `1242 × 2208` | 9:16 | Legacy iPhone fallback |
| `ipad-13` | App Store (iPad Pro 13″) | `2064 × 2752` | 3:4 | Required if `supportsTablet: true` |
| `android-phone` | Google Play (Phone) | `1080 × 1920` | 9:16 | Standard Google Play phone listing |
| `android-tablet` | Google Play (10″ Tablet) | `1600 × 2560` | 10:16 | Google Play tablet showcase |
| `social-carousel` | Instagram / Facebook | `1080 × 1350` | 4:5 | Promo carousel for launch posts |

## Presets Shorthand

- Default (`--sizes` omitted): `iphone-6.9,iphone-6.5,android-phone`
- `--sizes ios`: `iphone-6.9,iphone-6.5,iphone-5.5,ipad-13`
- `--sizes android`: `android-phone,android-tablet`
- `--sizes store`: `iphone-6.9,iphone-6.5,iphone-5.5,ipad-13,android-phone,android-tablet`
- `--sizes all`: All 7 presets above.

## Verification Checklist

Every exported PNG must pass:
```bash
sips -g pixelWidth -g pixelHeight -g hasAlpha <file.png>
# Expected: hasAlpha: no, exact pixelWidth & pixelHeight
```
