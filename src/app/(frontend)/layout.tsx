import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";

import { AppShell } from "@/components/app-shell";
import { I18nProvider } from "@/i18n/i18n-provider";
import { getT, requestLanguage } from "@/i18n/server";

import { QueryProvider } from "./query-provider";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz", "SOFT"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("nav");

  return {
    title: { default: "Foodorio", template: "%s · Foodorio" },
    description: t("appDescription"),
    applicationName: "Foodorio",
    appleWebApp: {
      capable: true,
      title: "Foodorio",
      statusBarStyle: "default",
    },
    icons: {
      icon: [
        { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: "/icons/apple-touch-icon.png",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcf9f4" },
    { media: "(prefers-color-scheme: dark)", color: "#150f0c" },
  ],
};

/** Follows the system colour scheme before first paint, and live after. */
const colorSchemeScript = `(() => {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => document.documentElement.classList.toggle("dark", media.matches);
  apply();
  media.addEventListener("change", apply);
})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const language = await requestLanguage();

  return (
    <html
      lang={language}
      className={`${inter.variable} ${fraunces.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: colorSchemeScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <I18nProvider language={language}>
          <QueryProvider>
            <AppShell>{children}</AppShell>
          </QueryProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
