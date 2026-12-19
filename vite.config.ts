import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";

// Public Supabase URL and Publishable Key (safe for browser bundles).
// Allows Cloudflare Workers Builds from GitHub to bundle client env vars
// even when .env.local is gitignored and Build Variables are not set manually.
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
  "https://jqygevcothenqfnergtk.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  "sb_publishable_h89y_MQCdUm99dqyQulPFw_RwCCAJby";

export default defineConfig({
  define: {
    "process.env.NEXT_PUBLIC_SUPABASE_URL": JSON.stringify(SUPABASE_URL),
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY":
      JSON.stringify(SUPABASE_ANON_KEY),
  },
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
