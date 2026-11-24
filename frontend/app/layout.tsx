import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { Footer } from "@/components/shell/Footer";
import { Nav } from "@/components/shell/Nav";
import "./globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  title: { default: "Aegis", template: "%s, Aegis" },
  description: "Check an AI agent's tool call before it runs.",
  ...(site ? { metadataBase: new URL(site) } : {}),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Nav />
        <main id="main" className="app-main">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
