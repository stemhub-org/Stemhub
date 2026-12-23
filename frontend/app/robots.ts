import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/projects", "/admin", "/auth", "/reset-password"] },
    sitemap: new URL("/sitemap.xml", SITE_URL).toString(),
  };
}
