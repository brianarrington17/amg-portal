import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const montserrat = Montserrat({ variable: "--font-display", subsets: ["latin"], weight: ["600", "700", "800"] });

// Every page reads the signed-in user, so pages render per request.
export const instant = false;

export const metadata: Metadata = {
  title: "AMG Portal",
  description: "Arrington Management Group store stats and scorecard",
  appleWebApp: { capable: true, title: "AMG Portal" },
  // The browser tab icon is app/favicon.ico. This one is for the iPhone home screen.
  icons: { apple: { url: "/brand/icon-180.png", sizes: "180x180" } },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#26282C" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${montserrat.variable}`}>
      <body data-theme="amg">{children}</body>
    </html>
  );
}
