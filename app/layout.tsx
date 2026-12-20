import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], weight: ["500", "600", "700"] });

// Every page reads the signed-in user, so pages render per request.
export const instant = false;

export const metadata: Metadata = {
  title: "AMG Portal",
  description: "Arrington Management Group store stats and scorecard",
  appleWebApp: { capable: true, title: "AMG Portal" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1240e0" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${grotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
