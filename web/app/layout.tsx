import type { Metadata, Viewport } from "next";
import { WebOtaWatcher } from "@/components/WebOtaWatcher";
import { webBackendConfig } from "@/config/backendConfig";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F7F7F5",
};

export const metadata: Metadata = {
  title: "ShotDropVN — Live Event Photo Gallery",
  description:
    "Xem và tải ảnh sự kiện chất lượng gốc theo thời gian thực ngay sau khi chụp.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      { url: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    ],
  },
};

function resolvePreconnectOrigin(): string | null {
  try {
    return new URL(webBackendConfig.supabase.url).origin;
  } catch {
    return null;
  }
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabaseOrigin = resolvePreconnectOrigin();

  return (
    <html lang="vi" className="h-full antialiased">
      <head>
        {supabaseOrigin && (
          <>
            <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={supabaseOrigin} />
          </>
        )}
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <WebOtaWatcher />
      </body>
    </html>
  );
}
