import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Geist } from "next/font/google";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "PROTECH PC POS",
  description: "Point of sale for PROTECH PC",
  appleWebApp: { capable: true, title: "PROTECH POS" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f766e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={cn("font-sans print:min-h-0 print:w-full print:min-w-0", geist.variable)}>
      <body className="print:m-0 print:min-h-0 print:w-full print:min-w-0 print:bg-white print:p-0">{children}</body>
    </html>
  );
}
