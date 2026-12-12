import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Proactive Computer Trading POS",
  description:
    "Point of sale (POS) system for retail shops with admin and cashier logins, inventory, barcode scanner input and barcode generator, discounts, Cash, GCash, Bank Transfer and Credit payments, shift open and close, backups, printable sales reports and receipts with optional TIN. Client Information records searchable by weekly, monthly and yearly period. Dark touch-friendly theme with a dashboard, 7-day sales chart and quick-cash buttons.",
  appleWebApp: {
    capable: true,
    title: "PROTECH POS",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f766e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
