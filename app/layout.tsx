import type { Metadata, Viewport } from "next";
import { Anton, Inter } from "next/font/google";
import "./globals.css";

const anton = Anton({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://other-half.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "other half — long-distance photobooth",
  description:
    "Take 4 black-and-white poses, send the link to your friend, and print your shared photobooth strip across any distance.",
  openGraph: {
    title: "other half — long-distance photobooth",
    description:
      "4 poses. 1 song. 2 cities. Finish your half of the photobooth strip.",
    type: "website",
    siteName: "other half",
  },
  twitter: {
    card: "summary_large_image",
    title: "other half — long-distance photobooth",
    description:
      "4 poses. 1 song. 2 cities. Finish your half of the photobooth strip.",
  },
};

export const viewport: Viewport = {
  themeColor: "#EDEAE3",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${anton.variable} ${inter.variable}`}>
      <body className="min-h-dvh bg-[#EDEAE3] text-[#121212] selection:bg-[#121212] selection:text-[#EDEAE3]">
        {children}
      </body>
    </html>
  );
}
