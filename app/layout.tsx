import type { Metadata } from "next";
import { Barlow_Condensed, IBM_Plex_Mono, Manrope } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const font = Manrope({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-main" }); // round shapes to match the round corners
const support = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-support" }); // codes, times, phone numbers and money in tables
const script = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-script" }); // big numbers

export const metadata: Metadata = {
  title: "Wekabag: luggage storage",
  description: "Demo luggage storage booking system by NDOYAI.",
};

// every page is built per visit so its scripts carry that visit's security code (see proxy.ts)
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const look = (jar.get("theme")?.value === "light" ? " light" : "") + (jar.get("motion")?.value === "off" ? " still" : "");
  return (
    <html lang="en" className={`${font.variable} ${support.variable} ${script.variable}${look}`} suppressHydrationWarning>
      <body>
        <p className="banner">Demo only. No real bookings or payments. <a href="/find">Find my booking</a> · <a href="/account">Account</a> · <a href="/credits">Photo credits</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p>
        {children}
      </body>
    </html>
  );
}
