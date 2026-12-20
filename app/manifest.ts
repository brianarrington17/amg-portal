import type { MetadataRoute } from "next";

// Lets managers add the portal to their phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AMG Portal",
    short_name: "AMG",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1240e0",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
