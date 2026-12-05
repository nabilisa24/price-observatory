import type { Metadata } from "next";
import { DM_Sans, DM_Serif_Display, IBM_Plex_Mono } from "next/font/google";
import { getServer } from "@/lib/api";
import type { DataStatus } from "@/lib/types";
import { MobileNav } from "@/components/shell/MobileNav";
import { Sidebar } from "@/components/shell/Sidebar";
import { TopBar } from "@/components/shell/TopBar";
import "./globals.css";

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const serif = DM_Serif_Display({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-dm-serif",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "The Price Observatory — Malaysian retail price intelligence",
    template: "%s · The Price Observatory",
  },
  description:
    "Explore Malaysian retail price observations from PriceCatcher: historical trends, geographic differences, forecasts and unusual observations.",
};

async function loadStatus(): Promise<DataStatus | null> {
  try {
    return await getServer<DataStatus>("/data/status");
  } catch {
    return null;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const status = await loadStatus();

  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:border focus:border-primary focus:bg-surface focus:px-4 focus:py-2 focus:text-sm"
        >
          Skip to content
        </a>
        <div className="flex min-h-screen">
          <Sidebar status={status} />
          <div className="min-w-0 flex-1">
            <MobileNav status={status} />
            <TopBar status={status} />
            <main id="main">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
