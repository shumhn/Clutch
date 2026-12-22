import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { JetBrains_Mono, Outfit, Space_Grotesk } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Header from "@/components/Header";
import BrandMark from "@/components/BrandMark";
import Link from "next/link";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const bartle = localFont({
  src: "./fonts/BBHBartle.ttf",
  variable: "--font-display-face",
  weight: "400",
  display: "swap",
});
const grotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-subhead",
});
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "Clutch — 1v1 Stock Pack Battles",
  description:
    "Crack five sealed stock packs side by side on Solana devnet. Call Clutch once to redraw a hidden card. Higher score sweeps both packs.",
};

export const viewport: Viewport = {
  themeColor: "#070B12",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${bartle.variable} ${grotesk.variable} ${jetbrains.variable}`}
    >
      <head>
        {/* Start the soundtrack independently of wallet and game hydration. */}
        <script async fetchPriority="high" src="/audio/music.js" />
      </head>
      <body className="font-sans">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-[1220px] px-4 pb-24 pt-6 sm:px-6 md:pb-16 md:pt-8">
            {children}
          </main>
          <footer className="mt-12 border-t border-white/[0.08]">
            <div className="mx-auto flex max-w-[1220px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex flex-col gap-2">
                <Link href="/" aria-label="Clutch home">
                  <BrandMark />
                </Link>
                <p className="text-xs text-[#64748B]">
                  Devnet demo · Mock tokens only, not company shares.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-6 text-sm text-[#94A3B8]">
                <Link className="hover:text-[#22D3EE]" href="/clutch#odds">
                  Pull odds
                </Link>
                <Link className="hover:text-[#22D3EE]" href="/clutch#how-it-works">
                  Rules
                </Link>
                <a
                  className="hover:text-[#22D3EE]"
                  href="https://explorer.solana.com/address/6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL?cluster=devnet"
                  target="_blank"
                  rel="noreferrer"
                >
                  Program ↗
                </a>
                <a
                  className="hover:text-[#22D3EE]"
                  href="https://docs.magicblock.gg"
                  target="_blank"
                  rel="noreferrer"
                >
                  MagicBlock ↗
                </a>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
