import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

const PRIVE = ["/admin", "/mon-espace", "/api/"];

// Robots des moteurs de recherche et de réponse IA, autorisés explicitement
// (citation du site dans ChatGPT, Perplexity, Gemini, Claude, Copilot…).
// Les pages privées restent fermées à tous.
const ROBOTS_IA = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
  "DuckAssistBot",
  "MistralAI-User",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVE },
      { userAgent: ROBOTS_IA, allow: ["/", "/llms.txt"], disallow: PRIVE },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
