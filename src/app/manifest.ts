import type { MetadataRoute } from "next";

import { getT } from "@/i18n/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const t = await getT("nav");

  return {
    name: "Foodorio",
    short_name: "Foodorio",
    description: t("appDescription"),
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fcf9f4",
    theme_color: "#fcf9f4",
    // Android (Chrome, Samsung Internet) lists the installed app in the share
    // sheet. iOS Safari has no Web Share Target. GET only shows a confirm page.
    share_target: {
      action: "/captures/share",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
