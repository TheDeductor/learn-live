import type { Metadata, Viewport } from "next";
import {
  Anek_Devanagari,
  Anek_Latin,
  Anek_Tamil,
  Anek_Telugu,
  Kalam,
  Kavivanar,
  Tenali_Ramakrishna,
} from "next/font/google";
import "./globals.css";
import "./cursors.css";

// Interface type: one family drawn for all four scripts.
const ui = Anek_Latin({ subsets: ["latin"], variable: "--font-ui", display: "swap" });

const uiDevanagari = Anek_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-ui-devanagari",
  display: "swap",
  preload: false,
});

const uiTelugu = Anek_Telugu({
  subsets: ["telugu"],
  variable: "--font-ui-telugu",
  display: "swap",
  preload: false,
});

const uiTamil = Anek_Tamil({
  subsets: ["tamil"],
  variable: "--font-ui-tamil",
  display: "swap",
  preload: false,
});

// Marker handwriting: only for what is written on the board.
const hand = Kalam({
  subsets: ["latin", "devanagari"],
  weight: ["400", "700"],
  variable: "--font-hand",
  display: "swap",
});

const telugu = Tenali_Ramakrishna({
  subsets: ["telugu", "latin"],
  weight: "400",
  variable: "--font-telugu",
  display: "swap",
});

const tamil = Kavivanar({
  subsets: ["latin", "tamil"],
  weight: "400",
  variable: "--font-tamil",
  display: "swap",
});

const fontVariables = [ui, uiDevanagari, uiTelugu, uiTamil, hand, telugu, tamil]
  .map((font) => font.variable)
  .join(" ");

export const metadata: Metadata = {
  title: "Whiteboard Teacher",
  description: "A patient teacher who draws your doubt step by step, in your language.",
  appleWebApp: { capable: true, title: "Whiteboard" },
};

export const viewport: Viewport = { themeColor: "#2c6379" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>{children}</body>
    </html>
  );
}
