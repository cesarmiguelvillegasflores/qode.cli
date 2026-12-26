import type { Access, Offer } from "./offer.ts";

// The servers the store shows without searching: well known ones, published by their own
// services. Their addresses and sign-ins were checked in December 2026.

const featured = (id: string, title: string, access: Access, target: string, page: string): Offer => ({
    id,
    title,
    description: "",
    access,
    target,
    page,
    featured: true,
});

export const FEATURED_SERVERS: readonly Offer[] = [
    featured("github", "GitHub", "key", "https://api.githubcopilot.com/mcp/", "https://github.com/github/github-mcp-server"),
    featured("expo", "Expo", "account", "https://mcp.expo.dev/mcp", "https://docs.expo.dev/eas/ai/mcp/"),
    featured("sentry", "Sentry", "account", "https://mcp.sentry.dev/mcp", "https://docs.sentry.io/product/sentry-mcp/"),
    featured("linear", "Linear", "account", "https://mcp.linear.app/mcp", "https://linear.app/docs/mcp"),
    featured("notion", "Notion", "account", "https://mcp.notion.com/mcp", "https://developers.notion.com/docs/mcp"),
    featured("vercel", "Vercel", "account", "https://mcp.vercel.com", "https://vercel.com/docs/mcp/vercel-mcp"),
    featured("supabase", "Supabase", "account", "https://mcp.supabase.com/mcp", "https://supabase.com/docs/guides/getting-started/mcp"),
    featured("stripe", "Stripe", "account", "https://mcp.stripe.com", "https://docs.stripe.com/mcp"),
    featured("canva", "Canva", "account", "https://mcp.canva.com/mcp", "https://www.canva.dev/docs/connect/mcp-server/"),
    featured("context7", "Context7", "open", "https://mcp.context7.com/mcp", "https://github.com/upstash/context7"),
    featured("deepwiki", "DeepWiki", "open", "https://mcp.deepwiki.com/mcp", "https://docs.devin.ai/work-with-devin/deepwiki-mcp"),
    featured("huggingface", "Hugging Face", "open", "https://huggingface.co/mcp", "https://huggingface.co/docs/hub/hf-mcp-server"),
    featured("playwright", "Playwright", "local", "npx -y @playwright/mcp@latest", "https://github.com/microsoft/playwright-mcp"),
    featured("chrome-devtools", "Chrome DevTools", "local", "npx -y chrome-devtools-mcp@latest", "https://github.com/ChromeDevTools/chrome-devtools-mcp"),
    featured("filesystem", "Filesystem", "local", "npx -y @modelcontextprotocol/server-filesystem .", "https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem"),
];
