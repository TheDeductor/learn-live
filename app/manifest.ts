import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Whiteboard Teacher",
    short_name: "Whiteboard",
    description: "A patient teacher who draws your doubt step by step, in your language.",
    id: "/",
    start_url: "/",
    display: "standalone",
    background_color: "#dbe8ed",
    theme_color: "#2c6379",
    categories: ["education"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
