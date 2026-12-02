import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const display = Source_Serif_4({ subsets: ["latin"], axes: ["opsz"], variable: "--font-display" });
const text = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-text" });
const figures = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-figures" });

export const metadata: Metadata = {
  title: "Purser · a budget your agent cannot pay strangers from",
  description:
    "An on-chain budget for AI agents on Celo. It pays only addresses backed by a verified person, and only so much to each person a day. The token itself asks the budget before any money moves.",
  openGraph: {
    title: "Purser",
    description: "Your agent pays people, not addresses. And only so much each day.",
  },
};

export const viewport: Viewport = { themeColor: "#f3efe4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${figures.variable}`}>
      <body>{children}</body>
    </html>
  );
}
