import type { Metadata } from "next";
import { Caveat, Kalam, Kavivanar, Tenali_Ramakrishna } from "next/font/google";
import "./globals.css";

const display = Caveat({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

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

export const metadata: Metadata = {
  title: "Whiteboard Teacher",
  description: "A patient teacher who draws your doubt step by step, in your language.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${hand.variable} ${telugu.variable} ${tamil.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
