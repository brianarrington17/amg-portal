import type { MetadataRoute } from "next";

// Lets managers add the portal to their phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AMG Portal",
    short_name: "AMG",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F3EF",
    theme_color: "#26282C",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      // Extra space around the logo, because Android crops this one to a circle.
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
