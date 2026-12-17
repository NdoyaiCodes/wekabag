import type { Metadata } from "next";
import { Geist, Manrope, Sacramento } from "next/font/google";
import { cookies } from "next/headers";
import { glassOf } from "@/lib/looks";
import "./globals.css";

const font = Manrope({ subsets: ["latin"], variable: "--font-main" });
const support = Geist({ subsets: ["latin"], variable: "--font-support" }); // small print, form fields and messages
const script = Sacramento({ subsets: ["latin"], weight: "400", variable: "--font-script", preload: false }); // city names only

export const metadata: Metadata = {
  title: "Wekabag: luggage storage",
  description: "Demo luggage storage booking system by NDOYAI.",
};

// every page is built per visit so its scripts carry that visit's security code (see proxy.ts)
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const look = (jar.get("theme")?.value === "light" ? " light" : "") + (jar.get("motion")?.value === "off" ? " still" : "") + ` ${glassOf(jar.get("glass")?.value)}`;
  return (
    <html lang="en" className={`${font.variable} ${support.variable} ${script.variable}${look}`} suppressHydrationWarning>
      <body>
        <p className="banner">Demo only. No real bookings or payments. <a href="/credits">Photo credits</a></p>
        {children}
      </body>
    </html>
  );
}
