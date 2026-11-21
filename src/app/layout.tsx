import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProvider } from '@/components/providers/app-provider';

export const metadata: Metadata = {
  title: 'Whisper Ledger | ويسبر ليدجر',
  description: 'Voice-first AI business ledger for sales, inventory, and expenses.',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Whisper Ledger',
  },
};

export const viewport: Viewport = {
  themeColor: '#111315',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        style={
          {
            '--font-inter': '"Inter", system-ui, sans-serif',
            '--font-cairo': '"Cairo", "Segoe UI", Tahoma, sans-serif',
            '--font-mono': 'ui-monospace, SFMono-Regular, Menlo, monospace',
          } as React.CSSProperties
        }
        className="font-sans antialiased min-h-screen bg-background text-foreground"
      >
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
