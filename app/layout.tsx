import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";

const heading = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-heading" });
const body = Figtree({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: "Wekabag: luggage storage",
  description: "Demo luggage storage booking system by NDOYAI.",
};

// every page is built per visit so its scripts carry that visit's security code (see proxy.ts)
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable}`}>
      <body>
        <p className="banner">Demo only. No real bookings or payments.</p>
        {children}
      </body>
    </html>
  );
}
