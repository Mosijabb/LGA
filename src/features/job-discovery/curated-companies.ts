// ---------------------------------------------------------------------------
// Curated company lists for quick ATS source setup
// ---------------------------------------------------------------------------
// These are well-known companies with public Greenhouse, Lever, and Ashby boards.
// Users can one-click add these instead of manually finding board tokens.

export interface CuratedCompany {
  name: string;
  providerType: "greenhouse" | "lever" | "ashby";
  boardToken: string;
  description?: string;
  category: "tech" | "fintech" | "ai" | "crypto" | "enterprise" | "remote-first" | "european";
}

export const CURATED_COMPANIES: readonly CuratedCompany[] = [
  // Greenhouse
  { name: "Stripe", providerType: "greenhouse", boardToken: "stripe", category: "fintech" },
  { name: "Airbnb", providerType: "greenhouse", boardToken: "airbnb", category: "tech" },
  { name: "Coinbase", providerType: "greenhouse", boardToken: "coinbase", category: "crypto" },
  { name: "Databricks", providerType: "greenhouse", boardToken: "databricks", category: "ai" },
  { name: "Figma", providerType: "greenhouse", boardToken: "figma", category: "tech" },
  { name: "Notion", providerType: "greenhouse", boardToken: "notion", category: "tech" },
  { name: "Linear", providerType: "greenhouse", boardToken: "linear", category: "tech" },
  { name: "Vercel", providerType: "greenhouse", boardToken: "vercel", category: "tech" },
  { name: "Supabase", providerType: "greenhouse", boardToken: "supabase", category: "tech" },
  { name: "Retool", providerType: "greenhouse", boardToken: "retool", category: "tech" },
  { name: "Scale AI", providerType: "greenhouse", boardToken: "scaleai", category: "ai" },
  { name: "Anthropic", providerType: "greenhouse", boardToken: "anthropic", category: "ai" },
  { name: "OpenAI", providerType: "greenhouse", boardToken: "openai", category: "ai" },
  { name: "Midjourney", providerType: "greenhouse", boardToken: "midjourney", category: "ai" },
  { name: "Hugging Face", providerType: "greenhouse", boardToken: "huggingface", category: "ai" },
  { name: "Weights & Biases", providerType: "greenhouse", boardToken: "wandb", category: "ai" },
  { name: "GitLab", providerType: "greenhouse", boardToken: "gitlab", category: "tech" },
  { name: "HashiCorp", providerType: "greenhouse", boardToken: "hashicorp", category: "enterprise" },
  { name: "Elastic", providerType: "greenhouse", boardToken: "elastic", category: "enterprise" },
  { name: "MongoDB", providerType: "greenhouse", boardToken: "mongodb", category: "enterprise" },
  { name: "Confluent", providerType: "greenhouse", boardToken: "confluent", category: "enterprise" },
  { name: "Snowflake", providerType: "greenhouse", boardToken: "snowflake", category: "enterprise" },
  { name: "DataDog", providerType: "greenhouse", boardToken: "datadog", category: "enterprise" },
  { name: "PagerDuty", providerType: "greenhouse", boardToken: "pagerduty", category: "enterprise" },
  { name: "Atlassian", providerType: "greenhouse", boardToken: "atlassian", category: "enterprise" },
  { name: "Shopify", providerType: "greenhouse", boardToken: "shopify", category: "tech" },
  { name: "Discord", providerType: "greenhouse", boardToken: "discord", category: "tech" },
  { name: "Reddit", providerType: "greenhouse", boardToken: "reddit", category: "tech" },
  { name: "Roblox", providerType: "greenhouse", boardToken: "roblox", category: "tech" },
  { name: "Twitch", providerType: "greenhouse", boardToken: "twitch", category: "tech" },
// Lever
  { name: "Netflix", providerType: "lever", boardToken: "netflix", category: "tech" },
  { name: "Spotify", providerType: "lever", boardToken: "spotify", category: "tech" },
  { name: "Dropbox", providerType: "lever", boardToken: "dropbox", category: "tech" },
  { name: "Quora", providerType: "lever", boardToken: "quora", category: "tech" },
  { name: "Coursera", providerType: "lever", boardToken: "coursera", category: "tech" },
  { name: "DigitalOcean", providerType: "lever", boardToken: "digitalocean", category: "tech" },
  { name: "Cloudflare", providerType: "lever", boardToken: "cloudflare", category: "tech" },
  { name: "Fastly", providerType: "lever", boardToken: "fastly", category: "tech" },
  { name: "PlanetScale", providerType: "lever", boardToken: "planetscale", category: "tech" },
  { name: "Railway", providerType: "lever", boardToken: "railway", category: "tech" },
  { name: "Render", providerType: "lever", boardToken: "render", category: "tech" },
  { name: "Fly.io", providerType: "lever", boardToken: "fly", category: "tech" },
  { name: "Temporal", providerType: "lever", boardToken: "temporal", category: "tech" },
  { name: "Prisma", providerType: "lever", boardToken: "prisma", category: "tech" },
  { name: "Turborepo", providerType: "lever", boardToken: "turborepo", category: "tech" },
  { name: "Clerk", providerType: "lever", boardToken: "clerk", category: "tech" },
  { name: "Auth0", providerType: "lever", boardToken: "auth0", category: "tech" },
  { name: "Stytch", providerType: "lever", boardToken: "stytch", category: "tech" },
  { name: "WorkOS", providerType: "lever", boardToken: "workos", category: "tech" },
  { name: "Superbase", providerType: "lever", boardToken: "superbase", category: "tech" },
  { name: "Upstash", providerType: "lever", boardToken: "upstash", category: "tech" },
  { name: "Trigger.dev", providerType: "lever", boardToken: "trigger", category: "tech" },
  { name: "Inngest", providerType: "lever", boardToken: "inngest", category: "tech" },
  { name: "Liveblocks", providerType: "lever", boardToken: "liveblocks", category: "tech" },
  { name: "PartyKit", providerType: "lever", boardToken: "partykit", category: "tech" },
  { name: "Socket.io", providerType: "lever", boardToken: "socketio", category: "tech" },
  { name: "tRPC", providerType: "lever", boardToken: "trpc", category: "tech" },

  // Ashby
  { name: "Figma", providerType: "ashby", boardToken: "figma", category: "tech" },
  { name: "Notion", providerType: "ashby", boardToken: "notion", category: "tech" },
  { name: "Linear", providerType: "ashby", boardToken: "linear", category: "tech" },
  { name: "Vercel", providerType: "ashby", boardToken: "vercel", category: "tech" },
  { name: "Supabase", providerType: "ashby", boardToken: "supabase", category: "tech" },
  { name: "Retool", providerType: "ashby", boardToken: "retool", category: "tech" },
  { name: "Scale AI", providerType: "ashby", boardToken: "scale", category: "ai" },
  { name: "Anthropic", providerType: "ashby", boardToken: "anthropic", category: "ai" },
  { name: "OpenAI", providerType: "ashby", boardToken: "openai", category: "ai" },
  { name: "Brex", providerType: "ashby", boardToken: "brex", category: "fintech" },
  { name: "Ramp", providerType: "ashby", boardToken: "ramp", category: "fintech" },
  { name: "Mercury", providerType: "ashby", boardToken: "mercury", category: "fintech" },
  { name: "Deel", providerType: "ashby", boardToken: "deel", category: "remote-first" },
  { name: "Remote.com", providerType: "ashby", boardToken: "remote", category: "remote-first" },
  { name: "Oyster", providerType: "ashby", boardToken: "oyster", category: "remote-first" },
  { name: "Velocity Global", providerType: "ashby", boardToken: "velocityglobal", category: "remote-first" },
  { name: "GitLab", providerType: "ashby", boardToken: "gitlab", category: "tech" },
  { name: "HashiCorp", providerType: "ashby", boardToken: "hashicorp", category: "enterprise" },
  { name: "Elastic", providerType: "ashby", boardToken: "elastic", category: "enterprise" },
  { name: "MongoDB", providerType: "ashby", boardToken: "mongodb", category: "enterprise" },
  { name: "Confluent", providerType: "ashby", boardToken: "confluent", category: "enterprise" },
  { name: "Snowflake", providerType: "ashby", boardToken: "snowflake", category: "enterprise" },
  { name: "DataDog", providerType: "ashby", boardToken: "datadog", category: "enterprise" },
];

export function getCuratedByProvider(providerType: "greenhouse" | "lever" | "ashby"): CuratedCompany[] {
  return CURATED_COMPANIES.filter((c) => c.providerType === providerType);
}

export function getCuratedByCategory(category: CuratedCompany["category"]): CuratedCompany[] {
  return CURATED_COMPANIES.filter((c) => c.category === category);
}

export function getCuratedCategories(): CuratedCompany["category"][] {
  return [...new Set(CURATED_COMPANIES.map((c) => c.category))];
}