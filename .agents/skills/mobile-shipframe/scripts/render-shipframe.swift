import Foundation
import CoreGraphics
import CoreText
import CoreImage
import ImageIO
import UniformTypeIdentifiers

// MARK: - JSON Models

struct ThemeConfig: Decodable {
    let bgTop: String
    let bgMid: String
    let bgBottom: String
    let glowPrimary: String
    let glowSecondary: String
    let textPrimary: String
    let textSecondary: String
    let accent: String
    let pillBg: String
    let pillBorder: String
    let pillText: String
    let chipBg: String
    let chipBorder: String
    let chipText: String
    let isDark: Bool
}

struct RenderJob: Decodable {
    let width: Int
    let height: Int
    let outputPath: String
    let theme: ThemeConfig
    let eyebrow: String?
    let eyebrowDot: Bool?
    let headline: String
    let subtitle: String?
    let badges: [String]?
    let layout: String
    let device: String
    let browserUrl: String?
    let windowTitle: String?
    let showCutout: Bool?
    let screenshotPath: String
    let secondaryScreenshotPath: String?
}

struct BatchSpec: Decodable {
    let jobs: [RenderJob]
}

// MARK: - Color & Font Helpers

let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
let ciContext = CIContext(options: [.useSoftwareRenderer: true, .workingColorSpace: sRGB])

func hexColor(_ hex: String, alpha: CGFloat = 1.0) -> CGColor {
    var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if cleaned.hasPrefix("#") { cleaned.removeFirst() }
    var rgb: UInt64 = 0
    Scanner(string: cleaned).scanHexInt64(&rgb)
    if cleaned.count == 8 {
        let r = CGFloat((rgb >> 24) & 0xFF) / 255.0
        let g = CGFloat((rgb >> 16) & 0xFF) / 255.0
        let b = CGFloat((rgb >> 8) & 0xFF) / 255.0
        let a = CGFloat(rgb & 0xFF) / 255.0
        return CGColor(colorSpace: sRGB, components: [r, g, b, a * alpha])!
    }
    let r = CGFloat((rgb >> 16) & 0xFF) / 255.0
    let g = CGFloat((rgb >> 8) & 0xFF) / 255.0
    let b = CGFloat(rgb & 0xFF) / 255.0
    return CGColor(colorSpace: sRGB, components: [r, g, b, alpha])!
}

func systemFont(size: CGFloat, weight: CGFloat) -> CTFont {
    let base = CTFontCreateUIFontForLanguage(.system, size, nil)
        ?? CTFontCreateWithName("HelveticaNeue" as CFString, size, nil)
    let traits: [CFString: Any] = [kCTFontWeightTrait: NSNumber(value: Double(weight))]
    let desc = CTFontDescriptorCreateWithAttributes([
        kCTFontTraitsAttribute: traits
    ] as CFDictionary)
    return CTFontCreateCopyWithAttributes(base, size, nil, desc)
}

func loadCGImage(at path: String) -> CGImage? {
    let url = URL(fileURLWithPath: path)
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    return CGImageSourceCreateImageAtIndex(src, 0, nil)
}

func roundedRectPath(_ rect: CGRect, radius: CGFloat) -> CGPath {
    let r = min(radius, min(rect.width, rect.height) / 2.0)
    return CGPath(roundedRect: rect, cornerWidth: r, cornerHeight: r, transform: nil)
}

// MARK: - Rich Text Helpers (Top-Down Layout Coordinates)

func makeParagraphStyle(alignment: CTTextAlignment, lineHeightMultiple: CGFloat) -> CTParagraphStyle {
    var align = alignment
    var lhMult = lineHeightMultiple
    return withUnsafePointer(to: &align) { alignPtr in
        withUnsafePointer(to: &lhMult) { lhPtr in
            let settings: [CTParagraphStyleSetting] = [
                CTParagraphStyleSetting(spec: .alignment, valueSize: MemoryLayout<CTTextAlignment>.size, value: alignPtr),
                CTParagraphStyleSetting(spec: .lineHeightMultiple, valueSize: MemoryLayout<CGFloat>.size, value: lhPtr)
            ]
            return CTParagraphStyleCreate(settings, settings.count)
        }
    }
}

/// Parses ShipFrame `*highlighted*` syntax inside headline strings
func buildHeadlineAttributedString(
    text: String,
    fontSize: CGFloat,
    baseColor: CGColor,
    accentColor: CGColor
) -> NSAttributedString {
    let result = NSMutableAttributedString()
    let font = systemFont(size: fontSize, weight: 0.62)
    let para = makeParagraphStyle(alignment: .center, lineHeightMultiple: 1.10)
    let kern = -fontSize * 0.016

    let parts = text.components(separatedBy: "*")
    for (idx, rawPart) in parts.enumerated() {
        if rawPart.isEmpty { continue }
        let isHighlighted = (idx % 2 == 1)
        // Prevent awkward splits inside highlighted short phrases (e.g. "mã QR", "Wi-Fi FTP")
        var part = rawPart.replacingOccurrences(of: "Wi-Fi", with: "Wi\u{2011}Fi")
        if isHighlighted && part.count <= 14 {
            part = part.replacingOccurrences(of: " ", with: "\u{00A0}")
        }
        let attrs: [NSAttributedString.Key: Any] = [
            kCTFontAttributeName as NSAttributedString.Key: font,
            kCTForegroundColorAttributeName as NSAttributedString.Key: isHighlighted ? accentColor : baseColor,
            kCTParagraphStyleAttributeName as NSAttributedString.Key: para,
            kCTKernAttributeName as NSAttributedString.Key: NSNumber(value: Double(kern))
        ]
        result.append(NSAttributedString(string: part, attributes: attrs))
    }
    return result
}

func buildSubtitleAttributedString(
    text: String,
    fontSize: CGFloat,
    color: CGColor
) -> NSAttributedString {
    let font = systemFont(size: fontSize, weight: 0.10)
    let para = makeParagraphStyle(alignment: .center, lineHeightMultiple: 1.24)
    let attrs: [NSAttributedString.Key: Any] = [
        kCTFontAttributeName as NSAttributedString.Key: font,
        kCTForegroundColorAttributeName as NSAttributedString.Key: color,
        kCTParagraphStyleAttributeName as NSAttributedString.Key: para
    ]
    return NSAttributedString(string: text, attributes: attrs)
}

func measureAttributedHeight(_ attrStr: NSAttributedString, maxWidth: CGFloat) -> CGSize {
    let framesetter = CTFramesetterCreateWithAttributedString(attrStr)
    let constraints = CGSize(width: maxWidth, height: 10000)
    return CTFramesetterSuggestFrameSizeWithConstraints(framesetter, CFRangeMake(0, 0), nil, constraints, nil)
}

/// Draws CoreText in a standard bottom-left CGContext using top-down `topY` coordinate.
func drawAttributedText(
    _ attrStr: NSAttributedString,
    in ctx: CGContext,
    canvasHeight: CGFloat,
    leftX: CGFloat,
    topY: CGFloat,
    width: CGFloat,
    height: CGFloat
) {
    let cgY = canvasHeight - topY - height
    let rect = CGRect(x: leftX, y: cgY, width: width, height: height)
    let framesetter = CTFramesetterCreateWithAttributedString(attrStr)
    let path = CGPath(rect: rect, transform: nil)
    let frame = CTFramesetterCreateFrame(framesetter, CFRangeMake(0, 0), path, nil)
    ctx.saveGState()
    ctx.textMatrix = .identity
    CTFrameDraw(frame, ctx)
    ctx.restoreGState()
}

// MARK: - Pill / Badge Drawing

func drawPill(
    in ctx: CGContext,
    canvasHeight: CGFloat,
    centerX: CGFloat,
    topY: CGFloat,
    text: String,
    fontSize: CGFloat,
    fontWeight: CGFloat,
    kernRatio: CGFloat,
    bgColor: CGColor,
    borderColor: CGColor,
    textColor: CGColor,
    dotColor: CGColor?,
    padX: CGFloat,
    padY: CGFloat
) -> CGFloat {
    let font = systemFont(size: fontSize, weight: fontWeight)
    let attrs: [NSAttributedString.Key: Any] = [
        kCTFontAttributeName as NSAttributedString.Key: font,
        kCTForegroundColorAttributeName as NSAttributedString.Key: textColor,
        kCTKernAttributeName as NSAttributedString.Key: NSNumber(value: Double(fontSize * kernRatio))
    ]
    let attrStr = NSAttributedString(string: text, attributes: attrs)
    let line = CTLineCreateWithAttributedString(attrStr)
    var ascent: CGFloat = 0
    var descent: CGFloat = 0
    var leading: CGFloat = 0
    let textWidth = CGFloat(CTLineGetTypographicBounds(line, &ascent, &descent, &leading))

    let dotDiameter = dotColor != nil ? fontSize * 0.44 : 0
    let dotGap = dotColor != nil ? fontSize * 0.45 : 0
    let pillW = textWidth + dotDiameter + dotGap + padX * 2
    let pillH = (ascent + descent) + padY * 2

    let cgY = canvasHeight - topY - pillH
    let pillRect = CGRect(x: centerX - pillW / 2.0, y: cgY, width: pillW, height: pillH)
    let pillPath = roundedRectPath(pillRect, radius: pillH / 2.0)

    ctx.saveGState()
    ctx.addPath(pillPath)
    ctx.setFillColor(bgColor)
    ctx.fillPath()

    ctx.addPath(pillPath)
    ctx.setStrokeColor(borderColor)
    ctx.setLineWidth(max(1.5, fontSize * 0.065))
    ctx.strokePath()

    var cursorX = pillRect.minX + padX
    if let dot = dotColor {
        let dotY = pillRect.midY - dotDiameter / 2.0
        // Outer soft halo
        let haloR = dotDiameter * 1.9
        ctx.setFillColor(dot.copy(alpha: 0.24) ?? dot)
        ctx.fillEllipse(in: CGRect(
            x: cursorX + dotDiameter / 2.0 - haloR / 2.0,
            y: pillRect.midY - haloR / 2.0,
            width: haloR,
            height: haloR
        ))
        ctx.setFillColor(dot)
        ctx.fillEllipse(in: CGRect(x: cursorX, y: dotY, width: dotDiameter, height: dotDiameter))
        cursorX += dotDiameter + dotGap
    }

    let baselineY = pillRect.midY - (ascent - descent) / 2.0
    ctx.textMatrix = .identity
    ctx.textPosition = CGPoint(x: cursorX, y: baselineY)
    CTLineDraw(line, ctx)
    ctx.restoreGState()

    return pillH
}

func drawChipRow(
    in ctx: CGContext,
    canvasHeight: CGFloat,
    canvasWidth: CGFloat,
    topY: CGFloat,
    badges: [String],
    fontSize: CGFloat,
    theme: ThemeConfig
) -> CGFloat {
    guard !badges.isEmpty else { return 0 }
    let padX = fontSize * 0.95
    let padY = fontSize * 0.48
    let gap = fontSize * 0.60
    let font = systemFont(size: fontSize, weight: 0.25)

    struct MeasuredChip {
        let text: String
        let line: CTLine
        let width: CGFloat
        let height: CGFloat
        let ascent: CGFloat
        let descent: CGFloat
    }

    var chips: [MeasuredChip] = []
    for text in badges.prefix(3) {
        let attrs: [NSAttributedString.Key: Any] = [
            kCTFontAttributeName as NSAttributedString.Key: font,
            kCTForegroundColorAttributeName as NSAttributedString.Key: hexColor(theme.chipText)
        ]
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: attrs))
        var a: CGFloat = 0, d: CGFloat = 0, l: CGFloat = 0
        let tw = CGFloat(CTLineGetTypographicBounds(line, &a, &d, &l))
        chips.append(MeasuredChip(
            text: text,
            line: line,
            width: tw + padX * 2,
            height: (a + d) + padY * 2,
            ascent: a,
            descent: d
        ))
    }

    let totalW = chips.reduce(0) { $0 + $1.width } + gap * CGFloat(max(0, chips.count - 1))
    let maxH = chips.map { $0.height }.max() ?? 0
    var curX = (canvasWidth - totalW) / 2.0
    let cgY = canvasHeight - topY - maxH

    let bg = hexColor(theme.chipBg, alpha: theme.isDark ? 0.88 : 0.94)
    let border = hexColor(theme.chipBorder)

    for chip in chips {
        let rect = CGRect(x: curX, y: cgY, width: chip.width, height: chip.height)
        let path = roundedRectPath(rect, radius: chip.height / 2.0)

        ctx.saveGState()
        ctx.setShadow(
            offset: CGSize(width: 0, height: -4),
            blur: 14,
            color: CGColor(colorSpace: sRGB, components: [0, 0, 0, theme.isDark ? 0.30 : 0.06])!
        )
        ctx.addPath(path)
        ctx.setFillColor(bg)
        ctx.fillPath()
        ctx.restoreGState()

        ctx.saveGState()
        ctx.addPath(path)
        ctx.setStrokeColor(border)
        ctx.setLineWidth(max(1.5, fontSize * 0.055))
        ctx.strokePath()

        let baselineY = rect.midY - (chip.ascent - chip.descent) / 2.0
        ctx.textMatrix = .identity
        ctx.textPosition = CGPoint(x: rect.minX + padX, y: baselineY)
        CTLineDraw(chip.line, ctx)
        ctx.restoreGState()

        curX += chip.width + gap
    }

    return maxH
}

// MARK: - Device Frame Renderer

struct DeviceStyleSpec {
    let outerTopHex: String
    let outerBottomHex: String
    let highlightAlpha: CGFloat
    let cornerRatio: CGFloat
    let bezelRatio: CGFloat
    let isAndroid: Bool
    let isTablet: Bool
}

func resolveDeviceSpec(_ device: String) -> DeviceStyleSpec {
    switch device {
    case "iphone-natural-titanium":
        return DeviceStyleSpec(
            outerTopHex: "#C7C2B8",
            outerBottomHex: "#878177",
            highlightAlpha: 0.45,
            cornerRatio: 0.145,
            bezelRatio: 0.036,
            isAndroid: false,
            isTablet: false
        )
    case "iphone-silver":
        return DeviceStyleSpec(
            outerTopHex: "#E8EAEF",
            outerBottomHex: "#A4AAB6",
            highlightAlpha: 0.55,
            cornerRatio: 0.145,
            bezelRatio: 0.036,
            isAndroid: false,
            isTablet: false
        )
    case "android-obsidian":
        return DeviceStyleSpec(
            outerTopHex: "#36383D",
            outerBottomHex: "#151618",
            highlightAlpha: 0.26,
            cornerRatio: 0.095,
            bezelRatio: 0.030,
            isAndroid: true,
            isTablet: false
        )
    case "android-silver":
        return DeviceStyleSpec(
            outerTopHex: "#D5DAE2",
            outerBottomHex: "#8E96A3",
            highlightAlpha: 0.45,
            cornerRatio: 0.095,
            bezelRatio: 0.030,
            isAndroid: true,
            isTablet: false
        )
    case "ipad-pro", "android-tablet":
        return DeviceStyleSpec(
            outerTopHex: "#3B3D42",
            outerBottomHex: "#191A1D",
            highlightAlpha: 0.30,
            cornerRatio: 0.055,
            bezelRatio: 0.028,
            isAndroid: device == "android-tablet",
            isTablet: true
        )
    default: // iphone-titanium-black
        return DeviceStyleSpec(
            outerTopHex: "#3D3F44",
            outerBottomHex: "#17181B",
            highlightAlpha: 0.30,
            cornerRatio: 0.145,
            bezelRatio: 0.036,
            isAndroid: false,
            isTablet: false
        )
    }
}

/// Renders a realistic macOS Browser (`browser-light` / `browser-dark`) or Desktop Tauri App (`desktop-macos` / `desktop-macos-dark`) window frame.
func renderWindowMockupImage(
    screenshot: CGImage,
    frameWidth: CGFloat,
    frameHeight: CGFloat,
    device: String,
    browserUrl: String?,
    windowTitle: String?
) -> CGImage? {
    let isBrowser = device.hasPrefix("browser")
    let isDarkChrome = device.hasSuffix("dark")
    let pad: CGFloat = 6.0
    let imgW = Int(ceil(frameWidth + pad * 2))
    let imgH = Int(ceil(frameHeight + pad * 2))

    guard let ctx = CGContext(
        data: nil,
        width: imgW,
        height: imgH,
        bitsPerComponent: 8,
        bytesPerRow: imgW * 4,
        space: sRGB,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return nil }

    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)

    let outerRect = CGRect(x: pad, y: pad, width: frameWidth, height: frameHeight)
    let cornerRadius = max(14.0, frameWidth * 0.015)
    let outerPath = roundedRectPath(outerRect, radius: cornerRadius)

    ctx.saveGState()
    ctx.addPath(outerPath)
    ctx.clip()

    // Window background
    let chromeBg = isDarkChrome ? hexColor("#16181D") : hexColor("#F3F3F1")
    ctx.setFillColor(chromeBg)
    ctx.fill(outerRect)

    let barH = max(34.0, frameHeight * (isBrowser ? 0.056 : 0.046))
    let barRect = CGRect(x: outerRect.minX, y: outerRect.maxY - barH, width: outerRect.width, height: barH)
    let contentRect = CGRect(x: outerRect.minX, y: outerRect.minY, width: outerRect.width, height: outerRect.height - barH)

    // Draw top window chrome bar
    let barGrad = CGGradient(
        colorsSpace: sRGB,
        colors: [
            isDarkChrome ? hexColor("#20232B") : hexColor("#FAFAF8"),
            isDarkChrome ? hexColor("#181A20") : hexColor("#EFEFEC")
        ] as CFArray,
        locations: [0.0, 1.0]
    )!
    ctx.drawLinearGradient(
        barGrad,
        start: CGPoint(x: barRect.midX, y: barRect.maxY),
        end: CGPoint(x: barRect.midX, y: barRect.minY),
        options: []
    )

    // macOS Traffic Lights
    let dotD = max(10.0, barH * 0.27)
    let dotGap = dotD * 0.68
    let dotY = barRect.midY - dotD / 2.0
    var dotX = barRect.minX + barH * 0.45
    let trafficColors = ["#FF5F57", "#FEBC2E", "#28C840"]
    for cHex in trafficColors {
        ctx.setFillColor(hexColor(cHex))
        ctx.fillEllipse(in: CGRect(x: dotX, y: dotY, width: dotD, height: dotD))
        dotX += dotD + dotGap
    }

    if isBrowser {
        // Centered Safari/Chrome URL address bar pill
        let pillW = min(barRect.width * 0.48, max(240.0, barRect.width * 0.42))
        let pillH = barH * 0.62
        let pillRect = CGRect(
            x: barRect.midX - pillW / 2.0,
            y: barRect.midY - pillH / 2.0,
            width: pillW,
            height: pillH
        )
        let pillPath = roundedRectPath(pillRect, radius: pillH / 2.0)
        ctx.addPath(pillPath)
        ctx.setFillColor(isDarkChrome ? hexColor("#0F1115") : hexColor("#FFFFFF"))
        ctx.fillPath()
        ctx.addPath(pillPath)
        ctx.setStrokeColor(isDarkChrome ? hexColor("#2E3340") : hexColor("#DCDCD6"))
        ctx.setLineWidth(1.2)
        ctx.strokePath()

        let urlText = browserUrl ?? "shotdrop.vn/s/live-qr"
        let fontSize = max(11.0, pillH * 0.46)
        let font = systemFont(size: fontSize, weight: 0.25)
        let textColor = isDarkChrome ? hexColor("#E4E4E7") : hexColor("#27272A")
        let attr = NSAttributedString(string: "🔒  \(urlText)", attributes: [
            kCTFontAttributeName as NSAttributedString.Key: font,
            kCTForegroundColorAttributeName as NSAttributedString.Key: textColor
        ])
        let line = CTLineCreateWithAttributedString(attr)
        var a: CGFloat = 0, d: CGFloat = 0, l: CGFloat = 0
        let tw = CGFloat(CTLineGetTypographicBounds(line, &a, &d, &l))
        ctx.textMatrix = .identity
        ctx.textPosition = CGPoint(x: pillRect.midX - tw / 2.0, y: pillRect.midY - (a - d) / 2.0)
        CTLineDraw(line, ctx)
    } else {
        // Native macOS Tauri Desktop App Titlebar
        let titleText = windowTitle ?? "ShotDropVN Desktop Studio — Tauri Sync"
        let fontSize = max(11.0, barH * 0.34)
        let font = systemFont(size: fontSize, weight: 0.35)
        let textColor = isDarkChrome ? hexColor("#D4D4D8") : hexColor("#3F3F46")
        let attr = NSAttributedString(string: titleText, attributes: [
            kCTFontAttributeName as NSAttributedString.Key: font,
            kCTForegroundColorAttributeName as NSAttributedString.Key: textColor
        ])
        let line = CTLineCreateWithAttributedString(attr)
        var a: CGFloat = 0, d: CGFloat = 0, l: CGFloat = 0
        let tw = CGFloat(CTLineGetTypographicBounds(line, &a, &d, &l))
        ctx.textMatrix = .identity
        ctx.textPosition = CGPoint(x: barRect.midX - tw / 2.0, y: barRect.midY - (a - d) / 2.0)
        CTLineDraw(line, ctx)
    }

    // Bottom divider of titlebar
    ctx.setFillColor(isDarkChrome ? hexColor("#2A2E39") : hexColor("#E2E2DC"))
    ctx.fill(CGRect(x: barRect.minX, y: barRect.minY, width: barRect.width, height: 1.2))

    // Draw Screenshot inside contentRect (top-aligned aspectFill)
    ctx.saveGState()
    ctx.clip(to: contentRect)
    ctx.setFillColor(isDarkChrome ? hexColor("#0F1115") : hexColor("#F7F7F5"))
    ctx.fill(contentRect)

    let srcW = CGFloat(screenshot.width)
    let srcH = CGFloat(screenshot.height)
    let scale = max(contentRect.width / srcW, contentRect.height / srcH)
    let drawW = srcW * scale
    let drawH = srcH * scale
    let drawX = contentRect.midX - drawW / 2.0
    let drawY = contentRect.maxY - drawH
    ctx.draw(screenshot, in: CGRect(x: drawX, y: drawY, width: drawW, height: drawH))
    ctx.restoreGState()

    ctx.restoreGState()

    // Outer window border ring
    ctx.saveGState()
    ctx.addPath(outerPath)
    ctx.setStrokeColor(isDarkChrome ? hexColor("#383E4C", alpha: 0.85) : hexColor("#D4D4CE", alpha: 0.95))
    ctx.setLineWidth(max(1.8, frameWidth * 0.0018))
    ctx.strokePath()
    ctx.restoreGState()

    return ctx.makeImage()
}
/// Renders a crisp, realistic device mockup (metallic frame + buttons + matte bezel + clipped screenshot + Dynamic Island/punch-hole)
/// into a standalone RGBA CGImage ready for flat or 3D-tilted compositing.
func renderDeviceMockupImage(
    screenshot: CGImage,
    frameWidth: CGFloat,
    frameHeight: CGFloat,
    device: String,
    showCutout: Bool,
    browserUrl: String? = nil,
    windowTitle: String? = nil
) -> CGImage? {
    if device.hasPrefix("browser") || device.hasPrefix("desktop") {
        return renderWindowMockupImage(
            screenshot: screenshot,
            frameWidth: frameWidth,
            frameHeight: frameHeight,
            device: device,
            browserUrl: browserUrl,
            windowTitle: windowTitle
        )
    }
    let spec = resolveDeviceSpec(device)
    let sideBtnW = max(3.0, frameWidth * 0.011)
    let pad = ceil(sideBtnW + 4.0)
    let imgW = Int(ceil(frameWidth + pad * 2))
    let imgH = Int(ceil(frameHeight + pad * 2))

    guard let ctx = CGContext(
        data: nil,
        width: imgW,
        height: imgH,
        bitsPerComponent: 8,
        bytesPerRow: imgW * 4,
        space: sRGB,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return nil }

    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)

    let outerRect = CGRect(x: pad, y: pad, width: frameWidth, height: frameHeight)
    let outerRadius = frameWidth * spec.cornerRatio
    let outerPath = roundedRectPath(outerRect, radius: outerRadius)

    // 1. Hardware side buttons
    ctx.saveGState()
    let btnColor = hexColor(spec.outerBottomHex)
    ctx.setFillColor(btnColor)
    if !spec.isTablet {
        if spec.isAndroid {
            // Right volume rocker + power
            let volH = frameHeight * 0.105
            let pwrH = frameHeight * 0.058
            ctx.addPath(roundedRectPath(CGRect(x: outerRect.maxX - 1, y: outerRect.minY + frameHeight * 0.63, width: sideBtnW, height: volH), radius: sideBtnW / 2))
            ctx.addPath(roundedRectPath(CGRect(x: outerRect.maxX - 1, y: outerRect.minY + frameHeight * 0.54, width: sideBtnW, height: pwrH), radius: sideBtnW / 2))
            ctx.fillPath()
        } else {
            // Left Action + Vol Up + Vol Down
            let actionH = frameHeight * 0.036
            let volH = frameHeight * 0.070
            let pwrH = frameHeight * 0.098
            ctx.addPath(roundedRectPath(CGRect(x: outerRect.minX - sideBtnW + 1, y: outerRect.minY + frameHeight * 0.77, width: sideBtnW, height: actionH), radius: sideBtnW / 2))
            ctx.addPath(roundedRectPath(CGRect(x: outerRect.minX - sideBtnW + 1, y: outerRect.minY + frameHeight * 0.675, width: sideBtnW, height: volH), radius: sideBtnW / 2))
            ctx.addPath(roundedRectPath(CGRect(x: outerRect.minX - sideBtnW + 1, y: outerRect.minY + frameHeight * 0.585, width: sideBtnW, height: volH), radius: sideBtnW / 2))
            // Right Power button
            ctx.addPath(roundedRectPath(CGRect(x: outerRect.maxX - 1, y: outerRect.minY + frameHeight * 0.625, width: sideBtnW, height: pwrH), radius: sideBtnW / 2))
            ctx.fillPath()
        }
    }
    ctx.restoreGState()

    // 2. Metallic outer frame gradient
    ctx.saveGState()
    ctx.addPath(outerPath)
    ctx.clip()
    let frameGrad = CGGradient(
        colorsSpace: sRGB,
        colors: [
            hexColor(spec.outerTopHex),
            hexColor(spec.outerBottomHex),
            hexColor(spec.outerTopHex, alpha: 0.92)
        ] as CFArray,
        locations: [0.0, 0.55, 1.0]
    )!
    ctx.drawLinearGradient(
        frameGrad,
        start: CGPoint(x: outerRect.minX, y: outerRect.maxY),
        end: CGPoint(x: outerRect.maxX, y: outerRect.minY),
        options: []
    )
    ctx.restoreGState()

    // 3. Inner deep-black glass bezel
    let rimThickness = max(4.0, frameWidth * 0.011)
    let bezelRect = outerRect.insetBy(dx: rimThickness, dy: rimThickness)
    let bezelRadius = max(8.0, outerRadius - rimThickness)
    let bezelPath = roundedRectPath(bezelRect, radius: bezelRadius)

    ctx.saveGState()
    ctx.addPath(bezelPath)
    ctx.setFillColor(hexColor("#09090B"))
    ctx.fillPath()
    ctx.restoreGState()

    // 4. Screen area (rounded rect clip + top-aligned AspectFill screenshot)
    let bezelPad = max(10.0, frameWidth * spec.bezelRatio)
    let screenRect = outerRect.insetBy(dx: bezelPad, dy: bezelPad)
    let screenRadius = max(8.0, outerRadius - bezelPad * 0.92)
    let screenPath = roundedRectPath(screenRect, radius: screenRadius)

    ctx.saveGState()
    ctx.addPath(screenPath)
    ctx.clip()

    // Fill behind screenshot in case of subpixel rounding
    ctx.setFillColor(hexColor("#111110"))
    ctx.fill(screenRect)

    let srcW = CGFloat(screenshot.width)
    let srcH = CGFloat(screenshot.height)
    let scale = max(screenRect.width / srcW, screenRect.height / srcH)
    let drawW = srcW * scale
    let drawH = srcH * scale
    // Align TOP of screenshot to TOP of screenRect (in bottom-left coords: maxY aligns)
    let drawX = screenRect.midX - drawW / 2.0
    let drawY = screenRect.maxY - drawH
    ctx.draw(screenshot, in: CGRect(x: drawX, y: drawY, width: drawW, height: drawH))

    // 5. Optional Hardware Cutout (Dynamic Island for iPhone, Punch-Hole for Android)
    if showCutout && !spec.isTablet {
        if spec.isAndroid {
            let holeD = screenRect.width * 0.032
            let holeX = screenRect.midX - holeD / 2.0
            let holeY = screenRect.maxY - screenRect.height * 0.016 - holeD
            ctx.setFillColor(hexColor("#070709"))
            ctx.fillEllipse(in: CGRect(x: holeX, y: holeY, width: holeD, height: holeD))
            // Subtle lens reflection
            ctx.setFillColor(CGColor(colorSpace: sRGB, components: [0.22, 0.30, 0.45, 0.55])!)
            ctx.fillEllipse(in: CGRect(x: holeX + holeD * 0.3, y: holeY + holeD * 0.3, width: holeD * 0.38, height: holeD * 0.38))
        } else {
            let islandW = screenRect.width * 0.275
            let islandH = screenRect.height * 0.0285
            let islandX = screenRect.midX - islandW / 2.0
            let islandY = screenRect.maxY - screenRect.height * 0.0135 - islandH
            let islandRect = CGRect(x: islandX, y: islandY, width: islandW, height: islandH)
            ctx.addPath(roundedRectPath(islandRect, radius: islandH / 2.0))
            ctx.setFillColor(hexColor("#060608"))
            ctx.fillPath()
            // Tiny front camera lens glint inside Dynamic Island
            let lensD = islandH * 0.46
            let lensX = islandRect.maxX - islandH * 0.92
            let lensY = islandRect.midY - lensD / 2.0
            ctx.setFillColor(CGColor(colorSpace: sRGB, components: [0.14, 0.20, 0.34, 0.72])!)
            ctx.fillEllipse(in: CGRect(x: lensX, y: lensY, width: lensD, height: lensD))
        }
    }
    ctx.restoreGState()

    // 6. Crisp outer specular metallic rim stroke
    ctx.saveGState()
    ctx.addPath(outerPath)
    ctx.setStrokeColor(CGColor(colorSpace: sRGB, components: [1, 1, 1, spec.highlightAlpha])!)
    ctx.setLineWidth(max(1.5, frameWidth * 0.0028))
    ctx.strokePath()
    ctx.restoreGState()

    return ctx.makeImage()
}

/// Pure-CoreGraphics 3D perspective yaw transform (100% sandbox-safe, zero GPU/Metal required).
func apply3DPerspective(to image: CGImage, tiltDirection: CGFloat) -> CGImage {
    // tiltDirection: -1.0 (left edge closer, facing right), +1.0 (right edge closer, facing left)
    let w = image.width
    let h = image.height
    guard w > 16, h > 16 else { return image }

    guard let ctx = CGContext(
        data: nil,
        width: w,
        height: h,
        bitsPerComponent: 8,
        bytesPerRow: w * 4,
        space: sRGB,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return image }

    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)

    let wf = CGFloat(w)
    let hf = CGFloat(h)
    let strips = 120
    let farScale: CGFloat = 0.905       // Far vertical edge is 90.5% height of near edge
    let horizInset: CGFloat = wf * 0.035 // Subtle horizontal foreshortening

    for i in 0..<strips {
        let t0 = CGFloat(i) / CGFloat(strips)
        let t1 = CGFloat(i + 1) / CGFloat(strips)
        let tm = (t0 + t1) * 0.5

        // Progress from near edge (0) to far edge (1)
        let depth = tiltDirection < 0 ? tm : (1.0 - tm)
        // Slight perspective curve (z-foreshortening)
        let persp = pow(depth, 1.08)
        let scaleY = 1.0 - (1.0 - farScale) * persp

        let stripH = hf * scaleY
        let stripY = (hf - stripH) * 0.52 // Slightly lower optical horizon

        // Map x with horizontal inset on the far side
        let xStart = tiltDirection < 0 ? (horizInset * 0.25) : (horizInset * 0.75)
        let usableW = wf - horizInset
        let dstX0 = xStart + t0 * usableW
        let dstX1 = xStart + t1 * usableW
        let dstW = max(1.0, (dstX1 - dstX0) + 0.85) // 0.85px overlap prevents any seam

        let srcX = Int(floor(t0 * wf))
        let srcNextX = Int(ceil(t1 * wf))
        let srcW = max(1, min(w - srcX, srcNextX - srcX))
        let cropRect = CGRect(x: srcX, y: 0, width: srcW, height: h)

        if let slice = image.cropping(to: cropRect) {
            ctx.draw(slice, in: CGRect(x: dstX0, y: stripY, width: dstW, height: stripH))
        }
    }

    return ctx.makeImage() ?? image
}

func drawDeviceWithShadow(
    _ deviceImg: CGImage,
    in ctx: CGContext,
    rect: CGRect,
    rotationDeg: CGFloat,
    isDark: Bool,
    shadowScale: CGFloat = 1.0
) {
    ctx.saveGState()
    let center = CGPoint(x: rect.midX, y: rect.midY)
    ctx.translateBy(x: center.x, y: center.y)
    if rotationDeg != 0 {
        ctx.rotate(by: rotationDeg * .pi / 180.0)
    }
    let localRect = CGRect(x: -rect.width / 2.0, y: -rect.height / 2.0, width: rect.width, height: rect.height)

    // Wide ambient shadow
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -rect.height * 0.018 * shadowScale),
        blur: rect.width * 0.075 * shadowScale,
        color: CGColor(colorSpace: sRGB, components: [0, 0, 0, (isDark ? 0.56 : 0.20) * shadowScale])!
    )
    ctx.draw(deviceImg, in: localRect)
    ctx.restoreGState()

    // Tighter grounding shadow + crisp top image
    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -rect.height * 0.006 * shadowScale),
        blur: rect.width * 0.022 * shadowScale,
        color: CGColor(colorSpace: sRGB, components: [0, 0, 0, (isDark ? 0.36 : 0.13) * shadowScale])!
    )
    ctx.draw(deviceImg, in: localRect)
    ctx.restoreGState()

    ctx.restoreGState()
}

// MARK: - Background Studio Canvas

func drawStudioBackground(in ctx: CGContext, width: CGFloat, height: CGFloat, theme: ThemeConfig, layout: String) {
    // 1. Base opaque 3-stop gradient
    let bgGrad = CGGradient(
        colorsSpace: sRGB,
        colors: [
            hexColor(theme.bgTop),
            hexColor(theme.bgMid),
            hexColor(theme.bgBottom)
        ] as CFArray,
        locations: [0.0, 0.52, 1.0]
    )!
    ctx.drawLinearGradient(
        bgGrad,
        start: CGPoint(x: width * 0.25, y: height),
        end: CGPoint(x: width * 0.75, y: 0),
        options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    )

    // 2. Ambient radial glow orbs
    let primaryCenter: CGPoint
    let secondaryCenter: CGPoint
    if layout == "panoramic-left" {
        primaryCenter = CGPoint(x: width * 0.92, y: height * 0.36)
        secondaryCenter = CGPoint(x: width * 0.15, y: height * 0.82)
    } else if layout == "panoramic-right" {
        primaryCenter = CGPoint(x: width * 0.08, y: height * 0.36)
        secondaryCenter = CGPoint(x: width * 0.85, y: height * 0.82)
    } else if layout == "bottom-caption" {
        primaryCenter = CGPoint(x: width * 0.50, y: height * 0.66)
        secondaryCenter = CGPoint(x: width * 0.82, y: height * 0.18)
    } else {
        primaryCenter = CGPoint(x: width * 0.50, y: height * 0.32)
        secondaryCenter = CGPoint(x: width * 0.84, y: height * 0.84)
    }

    let glowAlpha1: CGFloat = theme.isDark ? 0.30 : 0.20
    let glowAlpha2: CGFloat = theme.isDark ? 0.20 : 0.14

    let rad1 = CGGradient(
        colorsSpace: sRGB,
        colors: [
            hexColor(theme.glowPrimary, alpha: glowAlpha1),
            hexColor(theme.glowPrimary, alpha: glowAlpha1 * 0.35),
            hexColor(theme.glowPrimary, alpha: 0.0)
        ] as CFArray,
        locations: [0.0, 0.48, 1.0]
    )!
    ctx.drawRadialGradient(
        rad1,
        startCenter: primaryCenter,
        startRadius: 0,
        endCenter: primaryCenter,
        endRadius: max(width, height) * 0.56,
        options: []
    )

    let rad2 = CGGradient(
        colorsSpace: sRGB,
        colors: [
            hexColor(theme.glowSecondary, alpha: glowAlpha2),
            hexColor(theme.glowSecondary, alpha: 0.0)
        ] as CFArray,
        locations: [0.0, 1.0]
    )!
    ctx.drawRadialGradient(
        rad2,
        startCenter: secondaryCenter,
        startRadius: 0,
        endCenter: secondaryCenter,
        endRadius: max(width, height) * 0.44,
        options: []
    )

    // 3. Subtle studio micro-dot pattern (top 38% fading out)
    ctx.saveGState()
    let step = max(36.0, width * 0.042)
    let dotR = max(1.4, width * 0.0014)
    let dotRGB: CGFloat = theme.isDark ? 1.0 : 0.0
    var rowY = height - step * 0.8
    let minY = height * 0.58
    while rowY > minY {
        let progress = (rowY - minY) / (height - minY)
        let alpha = (theme.isDark ? 0.075 : 0.045) * progress
        ctx.setFillColor(CGColor(colorSpace: sRGB, components: [dotRGB, dotRGB, dotRGB, alpha])!)
        var colX = step * 0.8
        while colX < width - step * 0.4 {
            ctx.fillEllipse(in: CGRect(x: colX - dotR, y: rowY - dotR, width: dotR * 2, height: dotR * 2))
            colX += step
        }
        rowY -= step
    }
    ctx.restoreGState()
}

// MARK: - Slide Composition

func renderSlide(_ job: RenderJob) throws {
    let w = CGFloat(job.width)
    let h = CGFloat(job.height)
    let aspect = h / w // ~2.17 iPhone 6.9, 1.78 Android/5.5, 1.33 iPad, 1.25 IG 4:5

    guard let primaryImg = loadCGImage(at: job.screenshotPath) else {
        throw NSError(domain: "ShipFrame", code: 1, userInfo: [NSLocalizedDescriptionKey: "Cannot load screenshot: \(job.screenshotPath)"])
    }

    // Flat 24-bit RGB PNG context (NO alpha channel -> hasAlpha: no!)
    guard let ctx = CGContext(
        data: nil,
        width: job.width,
        height: job.height,
        bitsPerComponent: 8,
        bytesPerRow: job.width * 4,
        space: sRGB,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else {
        throw NSError(domain: "ShipFrame", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to allocate RGB CGContext"])
    }

    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    ctx.setAllowsFontSmoothing(true)
    ctx.setShouldSmoothFonts(true)

    drawStudioBackground(in: ctx, width: w, height: h, theme: job.theme, layout: job.layout)

    let isLandscapeCanvas = (w > h)
    let isCompactAspect = aspect < 1.50
    let textMaxW = w * (isLandscapeCanvas ? 0.82 : (isCompactAspect ? 0.86 : 0.84))
    let textLeftX = (w - textMaxW) / 2.0

    // Responsive headline font size that adapts gracefully to aspect ratio and length
    var headlineSize = isLandscapeCanvas
        ? min(w * 0.039, h * 0.058)
        : min(w * 0.072, h * (isCompactAspect ? 0.048 : 0.037))
    var headlineAttr = buildHeadlineAttributedString(
        text: job.headline,
        fontSize: headlineSize,
        baseColor: hexColor(job.theme.textPrimary),
        accentColor: hexColor(job.theme.accent)
    )
    var headlineMeasured = measureAttributedHeight(headlineAttr, maxWidth: textMaxW)
    let maxHeadlineH = h * (isLandscapeCanvas ? 0.125 : (isCompactAspect ? 0.145 : 0.135))
    let minHeadlineSize = isLandscapeCanvas ? (w * 0.025) : (w * 0.044)
    while headlineMeasured.height > maxHeadlineH && headlineSize > minHeadlineSize {
        headlineSize *= 0.93
        headlineAttr = buildHeadlineAttributedString(
            text: job.headline,
            fontSize: headlineSize,
            baseColor: hexColor(job.theme.textPrimary),
            accentColor: hexColor(job.theme.accent)
        )
        headlineMeasured = measureAttributedHeight(headlineAttr, maxWidth: textMaxW)
    }

    let subtitleSize = isLandscapeCanvas
        ? min(w * 0.0175, h * 0.026)
        : min(w * 0.031, h * (isCompactAspect ? 0.022 : 0.017))
    let subtitleAttr: NSAttributedString? = (job.subtitle?.isEmpty == false)
        ? buildSubtitleAttributedString(text: job.subtitle!, fontSize: subtitleSize, color: hexColor(job.theme.textSecondary))
        : nil
    let subtitleMeasured = subtitleAttr.map { measureAttributedHeight($0, maxWidth: textMaxW * 0.94) } ?? .zero

    let eyebrowSize = isLandscapeCanvas
        ? min(w * 0.0125, h * 0.019)
        : min(w * 0.022, h * (isCompactAspect ? 0.0155 : 0.012))
    let chipFontSize = isLandscapeCanvas
        ? min(w * 0.0135, h * 0.020)
        : min(w * 0.024, h * (isCompactAspect ? 0.0165 : 0.013))
    let hasEyebrow = (job.eyebrow?.isEmpty == false)
    let hasBadges = (job.badges?.isEmpty == false)

    // Pre-calculate total text block height
    let eyebrowEstH: CGFloat = hasEyebrow ? (eyebrowSize * 2.15) : 0
    let gapAfterEyebrow: CGFloat = hasEyebrow ? h * (isLandscapeCanvas ? 0.014 : 0.016) : 0
    let gapAfterHeadline: CGFloat = subtitleAttr != nil ? h * (isLandscapeCanvas ? 0.011 : 0.014) : 0
    let chipEstH: CGFloat = hasBadges ? (chipFontSize * 2.25) : 0
    let gapBeforeChips: CGFloat = hasBadges ? h * (isLandscapeCanvas ? 0.014 : 0.018) : 0
    let totalTextBlockH = eyebrowEstH + gapAfterEyebrow + headlineMeasured.height + gapAfterHeadline + subtitleMeasured.height + gapBeforeChips + chipEstH

    let isBottomCaption = (job.layout == "bottom-caption")
    let topPad = h * (isLandscapeCanvas ? 0.044 : (isCompactAspect ? 0.048 : 0.056))
    let textBlockStartY = isBottomCaption ? (h - totalTextBlockH - h * 0.048) : topPad

    // Draw Text Stack (Eyebrow → Headline → Subtitle → Chips)
    var cursorTopY = textBlockStartY
    if let eyebrow = job.eyebrow, !eyebrow.isEmpty {
        let drawnH = drawPill(
            in: ctx,
            canvasHeight: h,
            centerX: w / 2.0,
            topY: cursorTopY,
            text: eyebrow.uppercased(),
            fontSize: eyebrowSize,
            fontWeight: 0.45,
            kernRatio: 0.11,
            bgColor: hexColor(job.theme.pillBg),
            borderColor: hexColor(job.theme.pillBorder),
            textColor: hexColor(job.theme.pillText),
            dotColor: (job.eyebrowDot ?? false) ? hexColor(job.theme.accent) : nil,
            padX: eyebrowSize * 0.95,
            padY: eyebrowSize * 0.46
        )
        cursorTopY += drawnH + gapAfterEyebrow
    }

    drawAttributedText(
        headlineAttr,
        in: ctx,
        canvasHeight: h,
        leftX: textLeftX,
        topY: cursorTopY,
        width: textMaxW,
        height: headlineMeasured.height + 10
    )
    cursorTopY += headlineMeasured.height + gapAfterHeadline

    if let sub = subtitleAttr {
        let subW = textMaxW * 0.94
        drawAttributedText(
            sub,
            in: ctx,
            canvasHeight: h,
            leftX: (w - subW) / 2.0,
            topY: cursorTopY,
            width: subW,
            height: subtitleMeasured.height + 8
        )
        cursorTopY += subtitleMeasured.height
    }

    if let badges = job.badges, !badges.isEmpty {
        cursorTopY += gapBeforeChips
        let chipsH = drawChipRow(
            in: ctx,
            canvasHeight: h,
            canvasWidth: w,
            topY: cursorTopY,
            badges: badges,
            fontSize: chipFontSize,
            theme: job.theme
        )
        cursorTopY += chipsH
    }

    // Compute Device Area
    let deviceGap = h * (isLandscapeCanvas ? 0.032 : (isCompactAspect ? 0.032 : 0.038))
    let deviceAreaTopY: CGFloat = isBottomCaption ? (h * 0.045) : (cursorTopY + deviceGap)
    let deviceAreaBottomY: CGFloat = isBottomCaption ? (textBlockStartY - deviceGap) : h
    let availH = max(200, deviceAreaBottomY - deviceAreaTopY)

    let isWindowDevice = job.device.hasPrefix("browser") || job.device.hasPrefix("desktop")
    let spec = resolveDeviceSpec(job.device)
    let phoneRatio: CGFloat = isWindowDevice ? 0.625 : (spec.isTablet ? 1.38 : 2.08) // height / width
    let showCutout = job.showCutout ?? true

    if job.layout == "duo-overlap" {
        let secondaryImg = (job.secondaryScreenshotPath.flatMap { loadCGImage(at: $0) }) ?? primaryImg

        let frontW = isWindowDevice
            ? min(w * 0.68, availH * 0.94 / phoneRatio)
            : min(w * (isCompactAspect ? 0.48 : 0.64), availH * 1.08 / phoneRatio)
        let frontH = frontW * phoneRatio
        let backW = frontW * (isWindowDevice ? 0.86 : 0.90)
        let backH = backW * phoneRatio

        if let backRaw = renderDeviceMockupImage(screenshot: secondaryImg, frameWidth: backW, frameHeight: backH, device: job.device, showCutout: showCutout, browserUrl: job.browserUrl, windowTitle: job.windowTitle),
           let frontRaw = renderDeviceMockupImage(screenshot: primaryImg, frameWidth: frontW, frameHeight: frontH, device: job.device, showCutout: showCutout, browserUrl: job.browserUrl, windowTitle: job.windowTitle) {
            let back3D = apply3DPerspective(to: backRaw, tiltDirection: 1.0)
            let backAspect = CGFloat(back3D.height) / CGFloat(back3D.width)
            let drawBackW = backW * 1.04
            let drawBackH = drawBackW * backAspect

            if isWindowDevice {
                let backTopY = deviceAreaTopY + availH * 0.02
                let backCgY = h - backTopY - drawBackH
                let backRect = CGRect(x: w * 0.50 - drawBackW * 0.22, y: backCgY, width: drawBackW, height: drawBackH)
                drawDeviceWithShadow(back3D, in: ctx, rect: backRect, rotationDeg: -3.0, isDark: job.theme.isDark, shadowScale: 0.85)

                let frontTopY = deviceAreaTopY + availH * 0.11
                let frontCgY = h - frontTopY - frontH
                let frontRect = CGRect(x: w * 0.50 - frontW * 0.66, y: frontCgY, width: frontW, height: frontH)
                drawDeviceWithShadow(frontRaw, in: ctx, rect: frontRect, rotationDeg: 1.2, isDark: job.theme.isDark, shadowScale: 1.08)
            } else {
                // Position back phone upper-right so both screens remain clearly legible
                let backTopY = deviceAreaTopY + availH * 0.05
                let backCgY = h - backTopY - drawBackH
                let backRect = CGRect(x: w * 0.50 - drawBackW * 0.14, y: backCgY, width: drawBackW, height: drawBackH)
                drawDeviceWithShadow(back3D, in: ctx, rect: backRect, rotationDeg: -7.5, isDark: job.theme.isDark, shadowScale: 0.85)

                // Position front phone slightly lower-left in foreground
                let frontTopY = deviceAreaTopY + availH * 0.01
                let frontCgY = h - frontTopY - frontH
                let frontRect = CGRect(x: w * 0.50 - frontW * 0.78, y: frontCgY, width: frontW, height: frontH)
                drawDeviceWithShadow(frontRaw, in: ctx, rect: frontRect, rotationDeg: 3.0, isDark: job.theme.isDark, shadowScale: 1.08)
            }
        }
    } else {
        // Single-device layouts: hero-center, tilt-left, tilt-right, bottom-caption, panoramic-left, panoramic-right
        let widthFactor: CGFloat
        if isWindowDevice {
            widthFactor = isBottomCaption ? 0.80 : 0.86
        } else if isBottomCaption {
            widthFactor = isCompactAspect ? 0.50 : 0.74
        } else if job.layout == "tilt-left" || job.layout == "tilt-right" {
            widthFactor = isCompactAspect ? 0.56 : 0.77
        } else {
            widthFactor = isCompactAspect ? 0.58 : 0.80
        }

        let maxWFromHeight = isWindowDevice
            ? (availH * 0.94 / phoneRatio)
            : (isBottomCaption ? (availH * 1.04 / phoneRatio) : (availH * 1.18 / phoneRatio))
        let devW = min(w * widthFactor, maxWFromHeight)
        let devH = devW * phoneRatio

        if let baseMockup = renderDeviceMockupImage(
            screenshot: primaryImg,
            frameWidth: devW,
            frameHeight: devH,
            device: job.device,
            showCutout: showCutout,
            browserUrl: job.browserUrl,
            windowTitle: job.windowTitle
        ) {
            let finalMockup: CGImage
            let rotDeg: CGFloat
            var xOffset: CGFloat = 0

            switch job.layout {
            case "tilt-left":
                finalMockup = apply3DPerspective(to: baseMockup, tiltDirection: -1.0)
                rotDeg = isWindowDevice ? 1.2 : 2.8
                xOffset = -w * 0.012
            case "tilt-right":
                finalMockup = apply3DPerspective(to: baseMockup, tiltDirection: 1.0)
                rotDeg = isWindowDevice ? -1.2 : -2.8
                xOffset = w * 0.012
            case "panoramic-left":
                finalMockup = apply3DPerspective(to: baseMockup, tiltDirection: -1.0)
                rotDeg = 2.0
                xOffset = w * 0.22
            case "panoramic-right":
                finalMockup = apply3DPerspective(to: baseMockup, tiltDirection: 1.0)
                rotDeg = -2.0
                xOffset = -w * 0.22
            default:
                finalMockup = baseMockup
                rotDeg = 0
            }

            let drawW = devW * (isWindowDevice ? 1.01 : 1.04)
            let drawH = drawW * (CGFloat(finalMockup.height) / CGFloat(finalMockup.width))

            let topY: CGFloat
            if isWindowDevice {
                topY = deviceAreaTopY + max(0, (availH - drawH) * 0.35)
            } else if isBottomCaption {
                topY = deviceAreaTopY + max(-drawH * 0.08, (availH - drawH) * 0.42)
            } else {
                topY = deviceAreaTopY
            }

            let cgY = h - topY - drawH
            let drawRect = CGRect(
                x: (w - drawW) / 2.0 + xOffset,
                y: cgY,
                width: drawW,
                height: drawH
            )
            drawDeviceWithShadow(finalMockup, in: ctx, rect: drawRect, rotationDeg: rotDeg, isDark: job.theme.isDark)
        }
    }

    // Write Flat RGB PNG
    let outURL = URL(fileURLWithPath: job.outputPath)
    try FileManager.default.createDirectory(at: outURL.deletingLastPathComponent(), withIntermediateDirectories: true)
    guard let flatImg = ctx.makeImage(),
          let dest = CGImageDestinationCreateWithURL(outURL as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        throw NSError(domain: "ShipFrame", code: 3, userInfo: [NSLocalizedDescriptionKey: "Failed to encode PNG: \(job.outputPath)"])
    }
    CGImageDestinationAddImage(dest, flatImg, nil)
    if !CGImageDestinationFinalize(dest) {
        throw NSError(domain: "ShipFrame", code: 4, userInfo: [NSLocalizedDescriptionKey: "Failed to write PNG: \(job.outputPath)"])
    }
}

// MARK: - Entry Point

let cliArgs = CommandLine.arguments
guard cliArgs.count >= 2 else {
    fputs("Usage: render-shipframe <batch-job.json>\n", stderr)
    exit(1)
}

do {
    let specURL = URL(fileURLWithPath: cliArgs[1])
    let data = try Data(contentsOf: specURL)
    let batch = try JSONDecoder().decode(BatchSpec.self, from: data)
    for job in batch.jobs {
        try renderSlide(job)
        print("RENDERED \(job.width)x\(job.height) \(job.outputPath)")
    }
} catch {
    fputs("ERROR: \(error.localizedDescription)\n", stderr)
    exit(1)
}
