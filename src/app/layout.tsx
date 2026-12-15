import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Space_Grotesk({ variable: "--font-display-face", subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "UMingle: Meet random people. Complete challenges.", template: "%s · UMingle" },
  description: "Turn every random video chat into a fun challenge. Meet people, complete missions, collect coins, and customize your identity.",
};

export const viewport: Viewport = { themeColor: "#07070c", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div aria-hidden className="app-backdrop">
          <div className="grid-dots" />
        </div>
        {children}
      </body>
    </html>
  );
}
