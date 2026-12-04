import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, IM_Fell_English } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Display face: a 17th-century English type revival, close to the engraved
// lettering on Sanborn title pages.
const fell = IM_Fell_English({
  variable: "--font-fell",
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GhostLot: what lies beneath your address",
  description:
    "See what stood on your lot 100 years ago, from Library of Congress Sanborn maps, cross-checked with EPA records.",
  metadataBase: new URL("https://ghostlot-nu.vercel.app"),
  openGraph: {
    title: "GhostLot: what lies beneath your address",
    description:
      "Type a US address and travel back 100 years: fire-insurance maps, EPA records and a Haunting Score.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#14110f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fell.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
