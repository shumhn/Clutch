import type { Metadata } from "next";
import { Inter, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Header from "@/components/Header";
import BrandMark from "@/components/BrandMark";
import Link from "next/link";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});
const display = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Clutch — Five cards. One second chance.",
  description:
    "Play five rounds of sealed stock cards. Once per battle, risk your revealed card for a new MagicBlock VRF draw.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${display.variable} ${mono.variable}`}
    >
      <body className="min-h-screen font-sans antialiased">
        <Providers>
          <Header />
          <main>{children}</main>
          <footer className="site-footer">
            <div className="page-container">
              <div className="footer-top">
                <div>
                  <Link href="/" aria-label="Clutch home">
                    <BrandMark />
                  </Link>
                  <p>Five cards. One second chance.</p>
                </div>
                <div className="footer-links">
                  <a
                    className="text-link"
                    href="https://explorer.solana.com/address/6Vh65V7jZCvUj847zw7dLGFKexqbPzkfKCuMAwVBgaDL?cluster=devnet"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Clutch program ↗
                  </a>
                  <a
                    className="text-link"
                    href="https://docs.magicblock.gg"
                    target="_blank"
                    rel="noreferrer"
                  >
                    MagicBlock
                  </a>
                </div>
              </div>
              <div className="footer-bottom">
                <p>Devnet edition · Tokens are not company shares.</p>
                <p>Clutch Packs use MagicBlock private rollups and VRF on devnet.</p>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
