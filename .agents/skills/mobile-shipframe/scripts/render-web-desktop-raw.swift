import Foundation
import CoreGraphics
import CoreText
import ImageIO
import UniformTypeIdentifiers

let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

func hex(_ hex: String, alpha: CGFloat = 1.0) -> CGColor {
    var c = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if c.hasPrefix("#") { c.removeFirst() }
    var rgb: UInt64 = 0
    Scanner(string: c).scanHexInt64(&rgb)
    let r = CGFloat((rgb >> 16) & 0xFF) / 255.0
    let g = CGFloat((rgb >> 8) & 0xFF) / 255.0
    let b = CGFloat(rgb & 0xFF) / 255.0
    return CGColor(colorSpace: sRGB, components: [r, g, b, alpha])!
}

func sysFont(_ size: CGFloat, weight: CGFloat = 0.0) -> CTFont {
    let base = CTFontCreateUIFontForLanguage(.system, size, nil)
        ?? CTFontCreateWithName("HelveticaNeue" as CFString, size, nil)
    let traits: [CFString: Any] = [kCTFontWeightTrait: NSNumber(value: Double(weight))]
    let desc = CTFontDescriptorCreateWithAttributes([kCTFontTraitsAttribute: traits] as CFDictionary)
    return CTFontCreateCopyWithAttributes(base, size, nil, desc)
}

func pathRect(_ r: CGRect, _ rad: CGFloat) -> CGPath {
    let cl = min(rad, min(r.width, r.height) / 2.0)
    return CGPath(roundedRect: r, cornerWidth: cl, cornerHeight: cl, transform: nil)
}

/// Top-down drawing helpers (y=0 at top of canvas)
struct Canvas {
    let ctx: CGContext
    let w: CGFloat
    let h: CGFloat

    func rect(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat) -> CGRect {
        return CGRect(x: x, y: h - y - height, width: width, height: height)
    }

    func fillBox(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat, radius: CGFloat = 0, color: CGColor, stroke: CGColor? = nil, lineWidth: CGFloat = 1.5, shadowAlpha: CGFloat = 0) {
        let cgR = rect(x, y, width, height)
        let p = CGPath(roundedRect: cgR, cornerWidth: min(radius, min(width, height)/2), cornerHeight: min(radius, min(width, height)/2), transform: nil)
        if shadowAlpha > 0 {
            ctx.saveGState()
            ctx.setShadow(offset: CGSize(width: 0, height: -4), blur: 14, color: hex("#000000", alpha: shadowAlpha))
            ctx.addPath(p)
            ctx.setFillColor(color)
            ctx.fillPath()
            ctx.restoreGState()
        } else {
            ctx.saveGState()
            ctx.addPath(p)
            ctx.setFillColor(color)
            ctx.fillPath()
            ctx.restoreGState()
        }
        if let st = stroke {
            ctx.saveGState()
            ctx.addPath(p)
            ctx.setStrokeColor(st)
            ctx.setLineWidth(lineWidth)
            ctx.strokePath()
            ctx.restoreGState()
        }
    }

    func fillCircle(_ cx: CGFloat, _ cy: CGFloat, _ r: CGFloat, color: CGColor) {
        ctx.saveGState()
        ctx.setFillColor(color)
        ctx.fillEllipse(in: CGRect(x: cx - r, y: h - cy - r, width: r * 2, height: r * 2))
        ctx.restoreGState()
    }

    @discardableResult
    func text(_ str: String, x: CGFloat, y: CGFloat, size: CGFloat, weight: CGFloat = 0.0, color: CGColor, align: String = "left") -> CGFloat {
        let f = sysFont(size, weight: weight)
        let attr = NSAttributedString(string: str, attributes: [
            kCTFontAttributeName as NSAttributedString.Key: f,
            kCTForegroundColorAttributeName as NSAttributedString.Key: color
        ])
        let line = CTLineCreateWithAttributedString(attr)
        var a: CGFloat = 0, d: CGFloat = 0, l: CGFloat = 0
        let tw = CGFloat(CTLineGetTypographicBounds(line, &a, &d, &l))
        var drawX = x
        if align == "center" { drawX = x - tw / 2.0 }
        else if align == "right" { drawX = x - tw }
        let baselineY = h - y - a
        ctx.saveGState()
        ctx.textMatrix = .identity
        ctx.textPosition = CGPoint(x: drawX, y: baselineY)
        CTLineDraw(line, ctx)
        ctx.restoreGState()
        return tw
    }

    /// Draws an authentic editorial portrait/event photo card with rich gradient + subject silhouette + lighting bokeh
    func drawEditorialPhoto(_ x: CGFloat, _ y: CGFloat, _ width: CGFloat, _ height: CGFloat, radius: CGFloat, paletteIndex: Int, tag: String?, numberLabel: String, buttonLabel: String?, isSelected: Bool = false) {
        let cgR = rect(x, y, width, height)
        let p = CGPath(roundedRect: cgR, cornerWidth: radius, cornerHeight: radius, transform: nil)

        ctx.saveGState()
        ctx.addPath(p)
        ctx.clip()

        let palettes: [(String, String, String)] = [
            ("#E7D6C4", "#C69C7B", "#3A2820"),
            ("#D5E3E8", "#8BAABB", "#1F3541"),
            ("#F2DFCE", "#D8A48F", "#422723"),
            ("#DCE6DC", "#89A894", "#1F3327"),
            ("#E9E0D8", "#B59E8C", "#2C2420"),
            ("#DFD8E8", "#9B89B3", "#2A2138"),
            ("#F0E4D0", "#C89D66", "#3B2A18"),
            ("#D8E4E2", "#789E9A", "#1B2E2C")
        ]
        let pal = palettes[paletteIndex % palettes.count]

        let grad = CGGradient(colorsSpace: sRGB, colors: [hex(pal.0), hex(pal.1), hex(pal.2)] as CFArray, locations: [0.0, 0.58, 1.0])!
        ctx.drawLinearGradient(grad, start: CGPoint(x: cgR.minX, y: cgR.maxY), end: CGPoint(x: cgR.maxX, y: cgR.minY), options: [])

        // Soft studio bokeh light orbs
        ctx.setFillColor(hex("#FFFFFF", alpha: 0.24))
        ctx.fillEllipse(in: CGRect(x: cgR.minX + width * 0.14, y: cgR.maxY - height * 0.34, width: width * 0.28, height: width * 0.28))
        ctx.setFillColor(hex("#FFF7ED", alpha: 0.18))
        ctx.fillEllipse(in: CGRect(x: cgR.maxX - width * 0.36, y: cgR.maxY - height * 0.48, width: width * 0.32, height: width * 0.32))

        // Stylized editorial portrait silhouette (head + shoulders + camera flash rim highlight)
        let cx = cgR.midX
        let headR = min(width, height) * 0.155
        let headCY = cgR.minY + height * 0.56
        // Warm skin/portrait glow halo
        ctx.setFillColor(hex("#FFFBEB", alpha: 0.26))
        ctx.fillEllipse(in: CGRect(x: cx - headR * 1.45, y: headCY - headR * 1.45, width: headR * 2.9, height: headR * 2.9))
        // Shoulders
        let shW = width * 0.64
        let shH = height * 0.44
        let shRect = CGRect(x: cx - shW / 2.0, y: cgR.minY - shH * 0.22, width: shW, height: shH)
        ctx.addPath(CGPath(roundedRect: shRect, cornerWidth: shW * 0.38, cornerHeight: shW * 0.38, transform: nil))
        ctx.setFillColor(hex(pal.2, alpha: 0.88))
        ctx.fillPath()
        // Head
        ctx.setFillColor(hex(pal.2, alpha: 0.92))
        ctx.fillEllipse(in: CGRect(x: cx - headR, y: headCY - headR, width: headR * 2, height: headR * 2))

        // Bottom dark scrim for controls
        let scrimH = height * 0.28
        let scrimRect = CGRect(x: cgR.minX, y: cgR.minY, width: width, height: scrimH)
        let scrimGrad = CGGradient(colorsSpace: sRGB, colors: [hex("#000000", alpha: 0.0), hex("#000000", alpha: 0.65)] as CFArray, locations: [0.0, 1.0])!
        ctx.drawLinearGradient(scrimGrad, start: CGPoint(x: scrimRect.midX, y: scrimRect.maxY), end: CGPoint(x: scrimRect.midX, y: scrimRect.minY), options: [])

        ctx.restoreGState()

        // Border
        ctx.saveGState()
        ctx.addPath(p)
        ctx.setStrokeColor(isSelected ? hex("#16A34A") : hex("#D6D3CD"))
        ctx.setLineWidth(isSelected ? 4.0 : 1.5)
        ctx.strokePath()
        ctx.restoreGState()

        if let t = tag {
            let isGreen = t.contains("MỚI") || t.contains("OUTBOX") || t.contains("QR")
            fillBox(x + 14, y + 14, CGFloat(t.count) * 9.5 + 24, 30, radius: 15, color: isGreen ? hex("#16A34A") : hex("#111110", alpha: 0.78))
            text(t, x: x + 26, y: y + 21, size: 13, weight: 0.6, color: hex("#FFFFFF"))
        }

        text(numberLabel, x: x + 16, y: y + height - 34, size: 16, weight: 0.55, color: hex("#FFFFFF", alpha: 0.92))

        if let btn = buttonLabel {
            let bw: CGFloat = 114
            let bh: CGFloat = 38
            fillBox(x + width - bw - 14, y + height - bh - 12, bw, bh, radius: 19, color: hex("#111110", alpha: 0.86))
            text(btn, x: x + width - bw / 2 - 14, y: y + height - bh - 2, size: 14, weight: 0.55, color: hex("#FFFFFF"), align: "center")
        }
    }

    /// Draws a crisp stylized QR matrix inside the given top-down box
    func drawQrCode(_ x: CGFloat, _ y: CGFloat, _ size: CGFloat, darkColor: CGColor = hex("#111110")) {
        fillBox(x, y, size, size, radius: 16, color: hex("#FFFFFF"), stroke: hex("#E5E5E0"), lineWidth: 1.5)
        let pad = size * 0.10
        let inner = size - pad * 2
        let cells = 15
        let cell = inner / CGFloat(cells)

        func isFinder(_ r: Int, _ c: Int) -> Bool {
            let inTL = r < 4 && c < 4
            let inTR = r < 4 && c >= cells - 4
            let inBL = r >= cells - 4 && c < 4
            return inTL || inTR || inBL
        }

        for r in 0..<cells {
            for c in 0..<cells {
                let cx = x + pad + CGFloat(c) * cell
                let cy = y + pad + CGFloat(r) * cell
                if isFinder(r, c) {
                    let lr = r >= cells - 4 ? r - (cells - 4) : r
                    let lc = c >= cells - 4 ? c - (cells - 4) : c
                    let isBorder = lr == 0 || lr == 3 || lc == 0 || lc == 3
                    let isCenter = (lr == 1 || lr == 2) && (lc == 1 || lc == 2)
                    if isBorder || isCenter {
                        fillBox(cx, cy, cell * 0.96, cell * 0.96, radius: 2, color: darkColor)
                    }
                } else if (r * 7 + c * 13 + r * c) % 3 == 0 {
                    fillBox(cx + cell * 0.08, cy + cell * 0.08, cell * 0.84, cell * 0.84, radius: 2, color: darkColor)
                }
            }
        }
    }
}

func saveCanvas(_ width: Int, _ height: Int, outPath: String, draw: (Canvas) -> Void) throws {
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: width * 4,
        space: sRGB,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else { return }
    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)
    let c = Canvas(ctx: ctx, w: CGFloat(width), h: CGFloat(height))
    draw(c)

    let url = URL(fileURLWithPath: outPath)
    try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    guard let img = ctx.makeImage(),
          let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else { return }
    CGImageDestinationAddImage(dest, img, nil)
    CGImageDestinationFinalize(dest)
    print("GENERATED_RAW \(width)x\(height) \(outPath)")
}

// MARK: - 1. Web Guest Live Photo Stream (/s/wed24)

func generateWebLiveGallery(outPath: String) throws {
    try saveCanvas(1920, 1200, outPath: outPath) { c in
        c.fillBox(0, 0, c.w, c.h, color: hex("#F7F7F5"))

        // Top Sticky Header
        c.fillBox(0, 0, c.w, 84, color: hex("#F7F7F5"), stroke: hex("#E5E4DF"))
        c.fillBox(110, 18, 48, 48, radius: 13, color: hex("#111110"))
        c.text("SD", x: 134, y: 31, size: 20, weight: 0.7, color: hex("#FFFFFF"), align: "center")

        c.text("Wedding Minh & Lan — Grand Palace", x: 174, y: 20, size: 22, weight: 0.65, color: hex("#111110"))
        // Live pill
        c.fillBox(575, 21, 78, 28, radius: 14, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
        c.fillCircle(593, 35, 5, color: hex("#16A34A"))
        c.text("Live", x: 606, y: 26, size: 14, weight: 0.6, color: hex("#166534"))
        c.text("#wed24 • Ảnh gốc tự cập nhật theo thời gian thực", x: 174, y: 49, size: 15, weight: 0.15, color: hex("#57534E"))

        // Right header controls
        c.fillBox(1335, 22, 136, 42, radius: 21, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
        c.text("✓ Lưu nhiều", x: 1403, y: 33, size: 15, weight: 0.55, color: hex("#1C1917"), align: "center")

        c.fillBox(1485, 22, 165, 42, radius: 21, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
        c.text("⊞ Xem ảnh lớn", x: 1567, y: 33, size: 15, weight: 0.55, color: hex("#1C1917"), align: "center")

        c.fillBox(1664, 22, 146, 42, radius: 21, color: hex("#E7E5E0"))
        c.text("48 ảnh gốc", x: 1737, y: 33, size: 15, weight: 0.65, color: hex("#111110"), align: "center")

        // Share Link Row
        c.fillBox(1570, 104, 240, 42, radius: 21, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"), shadowAlpha: 0.04)
        c.text("🔗 Sao chép link album", x: 1690, y: 115, size: 15, weight: 0.55, color: hex("#111110"), align: "center")

        // 4-Column Masonry Photo Grid
        let cols = 4
        let leftPad: CGFloat = 110
        let gap: CGFloat = 22
        let colW = (c.w - leftPad * 2 - gap * CGFloat(cols - 1)) / CGFloat(cols)
        let rowHeights: [[CGFloat]] = [
            [470, 480],
            [430, 520],
            [500, 450],
            [445, 505]
        ]

        var num = 48
        for col in 0..<cols {
            var curY: CGFloat = 164
            for row in 0..<2 {
                let h = rowHeights[col][row]
                let x = leftPad + CGFloat(col) * (colW + gap)
                let tag = (col == 0 && row == 0) ? "MỚI VỪA CHỤP" : nil
                c.drawEditorialPhoto(
                    x,
                    curY,
                    colW,
                    h,
                    radius: 22,
                    paletteIndex: col * 2 + row,
                    tag: tag,
                    numberLabel: "#\(num)",
                    buttonLabel: "⬇ Lưu ảnh",
                    isSelected: (col == 0 && row == 0)
                )
                curY += h + gap
                num -= 1
            }
        }
    }
}

// MARK: - 2. Web Cinema Lightbox & Studio Color Filter Strip

func generateWebLightboxFilter(outPath: String) throws {
    try saveCanvas(1920, 1200, outPath: outPath) { c in
        c.fillBox(0, 0, c.w, c.h, color: hex("#0A0A0C"))

        // Top Bar
        c.fillBox(260, 28, 134, 40, radius: 20, color: hex("#FFFFFF", alpha: 0.14))
        c.text("Ảnh 1 / 48", x: 327, y: 39, size: 15, weight: 0.6, color: hex("#FFFFFF"), align: "center")

        c.fillBox(410, 28, 150, 40, radius: 20, color: hex("#FFFFFF", alpha: 0.16))
        c.text("Giữ xem gốc", x: 485, y: 39, size: 15, weight: 0.6, color: hex("#FFFFFF"), align: "center")

        c.fillBox(1604, 24, 52, 52, radius: 26, color: hex("#FFFFFF", alpha: 0.15))
        c.text("✕", x: 1630, y: 38, size: 20, weight: 0.6, color: hex("#FFFFFF"), align: "center")

        // Prev / Next arrows
        c.fillBox(270, 410, 56, 56, radius: 28, color: hex("#18181B"), stroke: hex("#3F3F46"))
        c.text("‹", x: 298, y: 420, size: 28, weight: 0.6, color: hex("#FFFFFF"), align: "center")

        c.fillBox(1594, 410, 56, 56, radius: 28, color: hex("#18181B"), stroke: hex("#3F3F46"))
        c.text("›", x: 1622, y: 420, size: 28, weight: 0.6, color: hex("#FFFFFF"), align: "center")

        // Center Stage Portrait Photo
        c.drawEditorialPhoto(
            510,
            84,
            900,
            660,
            radius: 24,
            paletteIndex: 2,
            tag: "HÀN QUỐC • 85%",
            numberLabel: "shotdrop_wed24_48.jpg • 24.2 MP",
            buttonLabel: nil,
            isSelected: false
        )

        // Bottom Filter Strip Card
        let panelX: CGFloat = 430
        let panelW: CGFloat = 1060
        c.fillBox(panelX, 768, panelW, 290, radius: 24, color: hex("#18181C"), stroke: hex("#2E2E36"))

        c.text("🎨 Bộ lọc màu Studio (Nhận diện chân dung AI)", x: panelX + 28, y: 790, size: 16, weight: 0.65, color: hex("#FFFFFF"))
        c.fillBox(panelX + 410, 785, 146, 28, radius: 14, color: hex("#16A34A"))
        c.text("Hàn Quốc • 85%", x: panelX + 483, y: 791, size: 13, weight: 0.65, color: hex("#FFFFFF"), align: "center")

        let presets = ["Ảnh gốc", "Da mịn", "Trong trẻo", "Hàn Quốc", "Film ấm", "Cinema", "Đen trắng"]
        let cardGap: CGFloat = 14
        let cardW = (panelW - 56 - cardGap * 6) / 7.0
        for (i, label) in presets.enumerated() {
            let cx = panelX + 28 + CGFloat(i) * (cardW + cardGap)
            let isSel = (i == 3)
            c.fillBox(cx, 826, cardW, 132, radius: 16, color: isSel ? hex("#27272F") : hex("#1F1F26"), stroke: isSel ? hex("#22C55E") : hex("#32323D"), lineWidth: isSel ? 2.5 : 1.2)
            c.drawEditorialPhoto(cx + 10, 836, cardW - 20, 82, radius: 10, paletteIndex: i, tag: nil, numberLabel: "", buttonLabel: nil)
            c.text(label, x: cx + cardW / 2, y: 928, size: 14, weight: isSel ? 0.65 : 0.4, color: isSel ? hex("#4ADE80") : hex("#D4D4D8"), align: "center")
        }

        // Intensity Slider Row
        c.fillBox(panelX + 28, 976, panelW - 56, 56, radius: 14, color: hex("#121216"), stroke: hex("#292932"))
        c.text("Độ đậm màu", x: panelX + 48, y: 995, size: 15, weight: 0.55, color: hex("#E4E4E7"))
        // Slider track
        let trackX = panelX + 180
        let trackW = panelW - 290
        c.fillBox(trackX, 1001, trackW, 8, radius: 4, color: hex("#2E2E38"))
        c.fillBox(trackX, 1001, trackW * 0.85, 8, radius: 4, color: hex("#16A34A"))
        c.fillCircle(trackX + trackW * 0.85, 1005, 11, color: hex("#22C55E"))
        c.text("85%", x: panelX + panelW - 56, y: 995, size: 15, weight: 0.65, color: hex("#4ADE80"), align: "right")

        // Download CTA Button
        c.fillBox(660, 1082, 600, 74, radius: 20, color: hex("#FFFFFF"))
        c.text("⬇  Lưu vào Album Ảnh (Tải ảnh đã lọc màu)", x: 960, y: 1107, size: 20, weight: 0.7, color: hex("#111110"), align: "center")
    }
}

// MARK: - 3. Web Studio Home & Multi-Session Dashboard

func generateWebStudioHome(outPath: String) throws {
    try saveCanvas(1920, 1200, outPath: outPath) { c in
        c.fillBox(0, 0, c.w, c.h, color: hex("#F7F7F5"))

        // Header
        c.fillBox(0, 0, c.w, 84, color: hex("#F7F7F5"), stroke: hex("#E5E4DF"))
        c.fillBox(150, 18, 48, 48, radius: 13, color: hex("#111110"))
        c.text("SD", x: 174, y: 31, size: 20, weight: 0.7, color: hex("#FFFFFF"), align: "center")
        c.text("ShotDropVN Studio", x: 214, y: 29, size: 22, weight: 0.7, color: hex("#111110"))
        c.fillBox(438, 27, 94, 30, radius: 15, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
        c.fillCircle(456, 42, 4.5, color: hex("#16A34A"))
        c.text("QR Live", x: 468, y: 33, size: 13, weight: 0.65, color: hex("#166534"))

        // Profile Pill
        c.fillBox(1530, 20, 240, 44, radius: 22, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
        c.fillCircle(1554, 42, 15, color: hex("#111110"))
        c.text("M", x: 1554, y: 34, size: 14, weight: 0.7, color: hex("#FFFFFF"), align: "center")
        c.text("@minhanh.studio", x: 1578, y: 33, size: 14, weight: 0.6, color: hex("#111110"))
        c.fillBox(1712, 29, 46, 26, radius: 13, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
        c.text("PRO", x: 1735, y: 35, size: 12, weight: 0.7, color: hex("#166534"), align: "center")

        // Top Row: Quick Album Lookup (Left) + Studio Account Summary (Right)
        c.fillBox(150, 128, 930, 270, radius: 24, color: hex("#FFFFFF"), stroke: hex("#E5E4DF"))
        c.text("Giao ảnh sự kiện qua QR", x: 194, y: 168, size: 34, weight: 0.7, color: hex("#111110"))
        c.text("Nhập mã phiên để mở album ảnh gốc, hoặc đăng nhập để quản lý phiên trên nhiều thiết bị.", x: 194, y: 222, size: 17, weight: 0.15, color: hex("#57534E"))
        c.fillBox(194, 296, 650, 62, radius: 16, color: hex("#FAFAF9"), stroke: hex("#D6D3CD"))
        c.text("#wed24", x: 222, y: 316, size: 20, weight: 0.55, color: hex("#111110"))
        c.fillBox(862, 296, 174, 62, radius: 16, color: hex("#111110"))
        c.text("Mở Album →", x: 949, y: 317, size: 18, weight: 0.65, color: hex("#FFFFFF"), align: "center")

        c.fillBox(1110, 128, 660, 270, radius: 24, color: hex("#FFFFFF"), stroke: hex("#E5E4DF"))
        c.text("Minh Anh Wedding Studio", x: 1150, y: 168, size: 24, weight: 0.7, color: hex("#111110"))
        c.fillBox(1636, 165, 96, 32, radius: 16, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
        c.text("GÓI PRO", x: 1684, y: 173, size: 13, weight: 0.7, color: hex("#166534"), align: "center")
        c.text("@minhanh.studio • studio@minhanh.vn • 0912 345 678", x: 1150, y: 206, size: 15, weight: 0.2, color: hex("#57534E"))
        c.fillBox(1150, 244, 580, 56, radius: 14, color: hex("#FAFAF9"), stroke: hex("#E5E4DF"))
        c.text("Phiên chụp QR đang mở song song", x: 1174, y: 263, size: 16, weight: 0.4, color: hex("#44403C"))
        c.text("3 / 20 phiên", x: 1704, y: 262, size: 17, weight: 0.7, color: hex("#16A34A"), align: "right")
        c.fillBox(1150, 318, 410, 52, radius: 14, color: hex("#111110"))
        c.text("Hồ sơ & Bảo mật Studio", x: 1355, y: 334, size: 16, weight: 0.65, color: hex("#FFFFFF"), align: "center")
        c.fillBox(1576, 318, 154, 52, radius: 14, color: hex("#F5F5F4"), stroke: hex("#D6D3CD"))
        c.text("Đăng xuất", x: 1653, y: 334, size: 16, weight: 0.6, color: hex("#292524"), align: "center")

        // Bottom Section: Multi-Session Manager
        c.fillBox(150, 434, 1620, 690, radius: 24, color: hex("#FFFFFF"), stroke: hex("#E5E4DF"))
        c.text("Phiên chụp đang hoạt động (3/20)", x: 194, y: 474, size: 26, weight: 0.7, color: hex("#111110"))
        c.text("Mã QR chia sẻ khách mời & mã ghép 6 ký tự cho ứng dụng Desktop Tauri", x: 194, y: 512, size: 16, weight: 0.15, color: hex("#57534E"))

        c.fillBox(1180, 474, 360, 52, radius: 14, color: hex("#FAFAF9"), stroke: hex("#D6D3CD"))
        c.text("Tên sự kiện mới...", x: 1204, y: 491, size: 16, weight: 0.2, color: hex("#78716C"))
        c.fillBox(1554, 474, 174, 52, radius: 14, color: hex("#111110"))
        c.text("+ Tạo phiên", x: 1641, y: 491, size: 16, weight: 0.65, color: hex("#FFFFFF"), align: "center")

        let sessions: [(String, String, String, String)] = [
            ("Wedding Minh & Lan — Grand Palace", "#wed24", "K8P4M9", "48 ảnh • Tự đóng 23:30"),
            ("Gala Dinner Techcombank 2026", "#gala88", "R3W9T2", "132 ảnh • Đang đồng bộ"),
            ("Lookbook Autumn Studio Shoot", "#look12", "M7N2Q5", "64 ảnh • Đang đồng bộ")
        ]

        for (i, s) in sessions.enumerated() {
            let cy = 576 + CGFloat(i) * 172
            c.fillBox(194, cy, 1532, 148, radius: 20, color: hex("#FAFAF9"), stroke: hex("#E5E4DF"))
            c.text(s.0, x: 230, y: cy + 28, size: 22, weight: 0.65, color: hex("#111110"))
            c.text("Mã QR: \(s.1)   •   Mã ghép Desktop: \(s.2)   •   \(s.3)", x: 230, y: cy + 66, size: 16, weight: 0.4, color: hex("#57534E"))

            c.fillBox(230, cy + 98, 92, 30, radius: 15, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
            c.fillCircle(248, cy + 113, 4.5, color: hex("#16A34A"))
            c.text("Live", x: 260, y: cy + 104, size: 13, weight: 0.65, color: hex("#166534"))

            c.fillBox(1210, cy + 46, 170, 54, radius: 14, color: hex("#111110"))
            c.text("Mở Album", x: 1295, y: cy + 63, size: 16, weight: 0.65, color: hex("#FFFFFF"), align: "center")

            c.fillBox(1394, cy + 46, 160, 54, radius: 14, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
            c.text("🔗 Copy Link", x: 1474, y: cy + 63, size: 16, weight: 0.55, color: hex("#1C1917"), align: "center")

            c.fillBox(1568, cy + 46, 122, 54, radius: 14, color: hex("#FEF2F2"), stroke: hex("#FECACA"))
            c.text("Đóng", x: 1629, y: cy + 63, size: 16, weight: 0.6, color: hex("#B91C1C"), align: "center")
        }
    }
}

// MARK: - 4. Desktop Tauri 2-Way Folder Sync (Inbox / Outbox / Canon FTP)

func drawDesktopTwoWaySyncBase(_ c: Canvas) {
    c.fillBox(0, 0, c.w, c.h, color: hex("#F7F7F5"))

    // Left SidebarRail (w = 340)
    c.fillBox(0, 0, 340, c.h, color: hex("#121316"))
    c.fillBox(24, 24, 46, 46, radius: 12, color: hex("#16A34A"))
    c.text("SD", x: 47, y: 36, size: 19, weight: 0.7, color: hex("#FFFFFF"), align: "center")
    c.text("ShotDropVN", x: 84, y: 24, size: 20, weight: 0.7, color: hex("#FFFFFF"))
    c.text("Desktop Studio v1.2.30", x: 84, y: 50, size: 13, weight: 0.3, color: hex("#A1A1AA"))
    c.fillBox(264, 28, 54, 26, radius: 13, color: hex("#14532D"), stroke: hex("#22C55E"))
    c.text("PRO", x: 291, y: 34, size: 12, weight: 0.7, color: hex("#86EFAC"), align: "center")

    // Account Box in Sidebar
    c.fillBox(20, 94, 300, 88, radius: 16, color: hex("#1C1E24"), stroke: hex("#2C303A"))
    c.text("Minh Anh Wedding Studio", x: 38, y: 112, size: 16, weight: 0.65, color: hex("#F4F4F5"))
    c.text("@minhanh.studio • 3/20 phiên mở", x: 38, y: 138, size: 13, weight: 0.25, color: hex("#A1A1AA"))
    c.text("Gói Pro • Hạn 20/12/2026", x: 38, y: 158, size: 12, weight: 0.5, color: hex("#4ADE80"))

    // Pairing Code Quick Claim
    c.text("GHÉP PHIÊN TỪ MOBILE", x: 24, y: 206, size: 12, weight: 0.65, color: hex("#71717A"))
    c.fillBox(20, 228, 206, 44, radius: 11, color: hex("#1C1E24"), stroke: hex("#2E323C"))
    c.text("Mã 6 ký tự (K8P4M9)", x: 34, y: 242, size: 14, weight: 0.4, color: hex("#A1A1AA"))
    c.fillBox(234, 228, 86, 44, radius: 11, color: hex("#16A34A"))
    c.text("Ghép", x: 277, y: 242, size: 14, weight: 0.65, color: hex("#FFFFFF"), align: "center")

    // Active Sessions List in Sidebar
    c.text("PHIÊN CHỤP ĐANG MỞ (3/20)", x: 24, y: 298, size: 12, weight: 0.65, color: hex("#71717A"))
    let sideSessions = [
        ("Wedding Minh & Lan", "#wed24 • Ghép: K8P4M9 • 48 ảnh", true),
        ("Gala Techcombank", "#gala88 • Ghép: R3W9T2 • 132 ảnh", false),
        ("Lookbook Fashion", "#look12 • Ghép: M7N2Q5 • 64 ảnh", false)
    ]
    for (i, s) in sideSessions.enumerated() {
        let sy = 322 + CGFloat(i) * 86
        c.fillBox(20, sy, 300, 74, radius: 14, color: s.2 ? hex("#16A34A", alpha: 0.18) : hex("#1A1C22"), stroke: s.2 ? hex("#22C55E") : hex("#272A34"))
        c.text(s.0, x: 38, y: sy + 16, size: 16, weight: 0.65, color: hex("#FFFFFF"))
        c.text(s.1, x: 38, y: sy + 42, size: 13, weight: 0.3, color: s.2 ? hex("#86EFAC") : hex("#A1A1AA"))
    }

    // Main Workspace Header
    c.fillBox(340, 0, 1580, 92, color: hex("#FFFFFF"), stroke: hex("#E5E4DF"))
    c.text("Wedding Minh & Lan — Grand Palace", x: 376, y: 20, size: 26, weight: 0.7, color: hex("#111110"))
    c.fillBox(828, 22, 86, 28, radius: 14, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
    c.fillCircle(846, 36, 4.5, color: hex("#16A34A"))
    c.text("LIVE", x: 858, y: 28, size: 13, weight: 0.7, color: hex("#166534"))
    c.text("QR: shotdrop.vn/s/wed24   •   Mã ghép Desktop: K8P4M9   •   Tự đóng lúc 23:30", x: 376, y: 54, size: 15, weight: 0.35, color: hex("#57534E"))

    c.fillBox(1510, 22, 174, 48, radius: 14, color: hex("#F5F5F4"), stroke: hex("#D6D3CD"))
    c.text("⊞ Hiện Mã QR", x: 1597, y: 37, size: 15, weight: 0.6, color: hex("#1C1917"), align: "center")
    c.fillBox(1698, 22, 190, 48, radius: 14, color: hex("#111110"))
    c.text("↑ Đẩy ảnh lên QR", x: 1793, y: 37, size: 15, weight: 0.65, color: hex("#FFFFFF"), align: "center")

    // 3-Card 2-Way Folder Sync & Canon FTP Strip
    c.fillBox(372, 114, 496, 126, radius: 18, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
    c.text("📥 INBOX (Ảnh gốc Mobile → Máy tính)", x: 396, y: 134, size: 15, weight: 0.65, color: hex("#111110"))
    c.fillBox(760, 130, 88, 26, radius: 13, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
    c.text("AUTO ON", x: 804, y: 136, size: 12, weight: 0.7, color: hex("#166534"), align: "center")
    c.text("~/Pictures/ShotDropVN/wed24/Inbox", x: 396, y: 166, size: 14, weight: 0.4, color: hex("#57534E"))
    c.text("✓ Đã tự tải về 36 ảnh JPEG gốc • Sẵn sàng mở Lightroom", x: 396, y: 198, size: 14, weight: 0.55, color: hex("#15803D"))

    c.fillBox(884, 114, 496, 126, radius: 18, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
    c.text("📤 OUTBOX (Ảnh retouch Lightroom → Web QR)", x: 908, y: 134, size: 15, weight: 0.65, color: hex("#111110"))
    c.fillBox(1268, 130, 92, 26, radius: 13, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
    c.text("WATCHING", x: 1314, y: 136, size: 12, weight: 0.7, color: hex("#166534"), align: "center")
    c.text("~/Pictures/ShotDropVN/wed24/Outbox", x: 908, y: 166, size: 14, weight: 0.4, color: hex("#57534E"))
    c.text("✓ Tự động đẩy 12 ảnh đã retouch lên mã QR #wed24", x: 908, y: 198, size: 14, weight: 0.55, color: hex("#15803D"))

    c.fillBox(1396, 114, 492, 126, radius: 18, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
    c.text("📡 Máy chủ Canon Wi-Fi FTP (Port 2121)", x: 1420, y: 134, size: 15, weight: 0.65, color: hex("#111110"))
    c.fillBox(1774, 130, 94, 26, radius: 13, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
    c.text("RUNNING", x: 1821, y: 136, size: 12, weight: 0.7, color: hex("#166534"), align: "center")
    c.text("ftp://192.168.1.45:2121  •  User: shotdrop / Pass: 123456", x: 1420, y: 166, size: 14, weight: 0.4, color: hex("#57534E"))
    c.text("✓ Nhận trực tiếp JPEG từ Canon R6 / R5 / 5D4 qua Wi-Fi", x: 1420, y: 198, size: 14, weight: 0.55, color: hex("#15803D"))

    // Filter Bar
    c.fillBox(372, 260, 146, 40, radius: 20, color: hex("#111110"))
    c.text("Tất cả (48)", x: 445, y: 271, size: 14, weight: 0.65, color: hex("#FFFFFF"), align: "center")
    c.fillBox(530, 260, 178, 40, radius: 20, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
    c.text("Inbox từ Mobile (36)", x: 619, y: 271, size: 14, weight: 0.55, color: hex("#292524"), align: "center")
    c.fillBox(720, 260, 198, 40, radius: 20, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))
    c.text("Outbox Retouched (12)", x: 819, y: 271, size: 14, weight: 0.55, color: hex("#292524"), align: "center")

    // 4x2 Photo Grid in Workspace
    let gridCols = 4
    let gxStart: CGFloat = 372
    let gGap: CGFloat = 20
    let cardW = (1516 - gGap * 3) / 4.0
    let cardH: CGFloat = 404
    for row in 0..<2 {
        for col in 0..<gridCols {
            let idx = row * 4 + col
            let cx = gxStart + CGFloat(col) * (cardW + gGap)
            let cy = 320 + CGFloat(row) * (cardH + gGap)
            let isOutbox = (idx % 2 == 0)
            c.drawEditorialPhoto(
                cx,
                cy,
                cardW,
                cardH,
                radius: 18,
                paletteIndex: idx,
                tag: isOutbox ? "OUTBOX • ĐÃ LÊN QR" : "INBOX • ĐÃ LƯU MAC",
                numberLabel: "IMG_\(9840 - idx).JPG",
                buttonLabel: "Mở Finder"
            )
        }
    }
}

func generateDesktopTwoWaySync(outPath: String) throws {
    try saveCanvas(1920, 1200, outPath: outPath) { c in
        drawDesktopTwoWaySyncBase(c)
    }
}

// MARK: - 5. Desktop Canon Wi-Fi FTP & Pro Auto-End Schedule View

func generateDesktopFtpAndQrStudio(outPath: String) throws {
    try saveCanvas(1920, 1200, outPath: outPath) { c in
        drawDesktopTwoWaySyncBase(c)
        c.fillBox(0, 0, c.w, c.h, color: hex("#111110", alpha: 0.35))

        // Right Studio Inspector Drawer (QR + Pairing + Auto-End Schedule + FTP Log)
        let dw: CGFloat = 560
        let dx = c.w - dw
        c.fillBox(dx, 0, dw, c.h, color: hex("#FFFFFF"), stroke: hex("#D6D3CD"))

        c.text("Mã QR Khách Mời & Lịch Đóng Phiên", x: dx + 34, y: 32, size: 24, weight: 0.7, color: hex("#111110"))
        c.text("Phiên #wed24 • Wedding Minh & Lan", x: dx + 34, y: 66, size: 15, weight: 0.3, color: hex("#57534E"))

        // QR Card
        c.fillBox(dx + 34, 108, dw - 68, 360, radius: 22, color: hex("#FAFAF9"), stroke: hex("#E5E4DF"))
        c.drawQrCode(dx + 140, 128, 240)
        c.text("shotdrop.vn/s/wed24", x: dx + dw / 2, y: 386, size: 18, weight: 0.7, color: hex("#111110"), align: "center")
        c.text("Mã ghép Desktop / Mobile: K8P4M9", x: dx + dw / 2, y: 418, size: 15, weight: 0.55, color: hex("#16A34A"), align: "center")

        // Pro Auto-End Schedule Card
        c.fillBox(dx + 34, 492, dw - 68, 250, radius: 22, color: hex("#FAFAF9"), stroke: hex("#E5E4DF"))
        c.text("⏱ Hẹn giờ tự động kết thúc phiên (PRO)", x: dx + 58, y: 518, size: 18, weight: 0.7, color: hex("#111110"))
        c.text("Tự động đóng phiên và thu hồi link QR khi hết thời gian sự kiện.", x: dx + 58, y: 550, size: 14, weight: 0.25, color: hex("#57534E"))

        let chips = ["Sau 2 giờ", "Sau 4 giờ", "23:30 Tối nay ✓", "Tắt hẹn giờ"]
        for (i, ch) in chips.enumerated() {
            let bx = dx + 58 + CGFloat(i % 2) * 224
            let by = 592 + CGFloat(i / 2) * 58
            let active = (i == 2)
            c.fillBox(bx, by, 210, 46, radius: 12, color: active ? hex("#16A34A") : hex("#FFFFFF"), stroke: active ? hex("#16A34A") : hex("#D6D3CD"))
            c.text(ch, x: bx + 105, y: by + 14, size: 14, weight: 0.65, color: active ? hex("#FFFFFF") : hex("#1C1917"), align: "center")
        }

        // Live Transfer Activity Log
        c.fillBox(dx + 34, 766, dw - 68, 390, radius: 22, color: hex("#141519"))
        c.text("NHẬT KÝ ĐỒNG BỘ REALTIME", x: dx + 58, y: 794, size: 14, weight: 0.7, color: hex("#86EFAC"))
        let logs = [
            "17:42:18  [OUTBOX] Đã đẩy IMG_9840_retouch.jpg lên QR #wed24",
            "17:42:05  [FTP 2121] Nhận IMG_9840.JPG (8.4 MB) từ Canon R6",
            "17:41:52  [INBOX] Đã lưu IMG_9839.JPG vào ~/Pictures/ShotDrop",
            "17:41:30  [OUTBOX] Đã đẩy IMG_9838_retouch.jpg lên QR #wed24",
            "17:41:11  [REALTIME] 18 khách đang xem trực tiếp album #wed24",
            "17:40:49  [INBOX] Đã lưu IMG_9837.JPG vào ~/Pictures/ShotDrop"
        ]
        for (i, l) in logs.enumerated() {
            c.text(l, x: dx + 58, y: 836 + CGFloat(i) * 48, size: 13.5, weight: 0.35, color: hex("#E4E4E7"))
        }
    }
}

// MARK: - 6. Desktop Pro SePay VietQR Upgrade Modal

func generateDesktopProSePay(outPath: String) throws {
    try saveCanvas(1920, 1200, outPath: outPath) { c in
        c.fillBox(0, 0, c.w, c.h, color: hex("#0F1115"))

        // Centered Account & Pro SePay Checkout Card
        let mw: CGFloat = 1140
        let mh: CGFloat = 940
        let mx = (c.w - mw) / 2.0
        let my = (c.h - mh) / 2.0
        c.fillBox(mx, my, mw, mh, radius: 28, color: hex("#FFFFFF"), stroke: hex("#E5E4DF"), shadowAlpha: 0.35)

        // Header
        c.text("Nâng cấp ShotDropVN Studio PRO", x: mx + 48, y: my + 42, size: 32, weight: 0.75, color: hex("#111110"))
        c.fillBox(mx + mw - 230, my + 42, 182, 40, radius: 20, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
        c.text("100.000đ / tháng", x: mx + mw - 139, y: my + 52, size: 16, weight: 0.7, color: hex("#166534"), align: "center")
        c.text("Kích hoạt tự động ngay sau khi chuyển khoản VietQR qua cổng SePay Webhook", x: mx + 48, y: my + 88, size: 17, weight: 0.25, color: hex("#57534E"))

        // Left Column: Duration Picker + Pro Benefits
        let lx = mx + 48
        let lw: CGFloat = 540
        c.text("CHỌN KỲ HẠN ĐĂNG KÝ", x: lx, y: my + 148, size: 13, weight: 0.7, color: hex("#78716C"))

        let plans = [("1 tháng", "100.000đ", true), ("3 tháng", "300.000đ", false), ("12 tháng", "1.200.000đ", false)]
        for (i, p) in plans.enumerated() {
            let px = lx + CGFloat(i) * 184
            c.fillBox(px, my + 178, 172, 92, radius: 18, color: p.2 ? hex("#111110") : hex("#FAFAF9"), stroke: p.2 ? hex("#111110") : hex("#D6D3CD"))
            c.text(p.0, x: px + 86, y: my + 198, size: 17, weight: 0.7, color: p.2 ? hex("#FFFFFF") : hex("#111110"), align: "center")
            c.text(p.1, x: px + 86, y: my + 230, size: 15, weight: 0.5, color: p.2 ? hex("#86EFAC") : hex("#57534E"), align: "center")
        }

        c.fillBox(lx, my + 298, lw, 360, radius: 22, color: hex("#FAFAF9"), stroke: hex("#E5E4DF"))
        c.text("Quyền lợi gói ShotDropVN Pro", x: lx + 28, y: my + 326, size: 20, weight: 0.7, color: hex("#111110"))
        let perks = [
            "✓  Mở tối đa 20 phiên chụp QR hoạt động song song",
            "✓  Không giới hạn số lượng ảnh tải lên mỗi phiên chụp",
            "✓  Đồng bộ 2 chiều Desktop Tauri (Inbox & Outbox Lightroom)",
            "✓  Máy chủ Canon Wi-Fi FTP (Port 2121) trên Mobile & Desktop",
            "✓  Hẹn giờ tự động kết thúc phiên chụp theo lịch sự kiện",
            "✓  Tắt Watermark & ưu tiên băng thông Realtime"
        ]
        for (i, pk) in perks.enumerated() {
            c.text(pk, x: lx + 28, y: my + 374 + CGFloat(i) * 44, size: 16, weight: 0.45, color: hex("#1C1917"))
        }

        // Transfer details box
        c.fillBox(lx, my + 682, lw, 210, radius: 22, color: hex("#ECFDF3"), stroke: hex("#BBF7D0"))
        c.text("Ngân hàng: VietinBank (ICB)   •   STK: 109887874675", x: lx + 28, y: my + 710, size: 16, weight: 0.65, color: hex("#14532D"))
        c.text("Chủ tài khoản: NGUYEN HOANG NAM", x: lx + 28, y: my + 746, size: 16, weight: 0.6, color: hex("#166534"))
        c.text("Số tiền: 100.000đ   •   Nội dung CK: SEVQR SDPRO8K4M2P", x: lx + 28, y: my + 782, size: 18, weight: 0.75, color: hex("#15803D"))
        c.text("⚡ Hệ thống tự động nâng cấp lên PRO trong 3–5 giây sau khi chuyển khoản", x: lx + 28, y: my + 828, size: 14, weight: 0.5, color: hex("#166534"))

        // Right Column: VietQR Box
        let rx = mx + 624
        let rw: CGFloat = 468
        c.fillBox(rx, my + 148, rw, 744, radius: 24, color: hex("#FAFAF9"), stroke: hex("#E5E4DF"))
        c.text("Quét mã VietQR để thanh toán", x: rx + rw / 2, y: my + 186, size: 22, weight: 0.7, color: hex("#111110"), align: "center")
        c.text("Mở App Ngân hàng bất kỳ → Quét mã QR", x: rx + rw / 2, y: my + 220, size: 15, weight: 0.3, color: hex("#57534E"), align: "center")

        c.drawQrCode(rx + 64, my + 266, 340)

        c.fillBox(rx + 54, my + 634, rw - 108, 44, radius: 22, color: hex("#FEF3C7"), stroke: hex("#FDE68A"))
        c.fillCircle(rx + 80, my + 656, 5.5, color: hex("#D97706"))
        c.text("Đang chờ SePay xác nhận chuyển khoản...", x: rx + rw / 2 + 10, y: my + 647, size: 14.5, weight: 0.65, color: hex("#92400E"), align: "center")

        c.fillBox(rx + 54, my + 704, rw - 108, 54, radius: 16, color: hex("#111110"))
        c.text("Đã chuyển khoản? Kiểm tra ngay", x: rx + rw / 2, y: my + 721, size: 16, weight: 0.65, color: hex("#FFFFFF"), align: "center")
    }
}

// MARK: - Main

let args = CommandLine.arguments
let outDir = args.count >= 2 ? args[1] : "marketing/screenshots/raw"

do {
    try generateWebLiveGallery(outPath: "\(outDir)/web-01-live-gallery.png")
    try generateWebLightboxFilter(outPath: "\(outDir)/web-02-lightbox-filter.png")
    try generateWebStudioHome(outPath: "\(outDir)/web-03-studio-home.png")
    try generateDesktopTwoWaySync(outPath: "\(outDir)/desktop-01-two-way-sync.png")
    try generateDesktopFtpAndQrStudio(outPath: "\(outDir)/desktop-02-ftp-qr-studio.png")
    try generateDesktopProSePay(outPath: "\(outDir)/desktop-03-pro-sepay.png")
} catch {
    fputs("ERROR: \(error.localizedDescription)\n", stderr)
    exit(1)
}
