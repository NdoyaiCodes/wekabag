import type { Metadata } from "next";
import { Barlow_Condensed, IBM_Plex_Mono, Inter } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import "./v2.css";

const font = Inter({ subsets: ["latin"], variable: "--font-main" });
const support = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-support" }); // labels, codes, times and figures
const script = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-script" }); // big numbers and headings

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
        <p className="banner">Demo only. No real bookings or payments. <a href="/credits">Photo credits</a></p>
        {children}
      </body>
    </html>
  );
}
