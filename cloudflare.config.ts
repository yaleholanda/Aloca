import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "aloca",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-19",
    compatibilityFlags: ["nodejs_compat"],
    domains: ["aloca.home473.com.br"],
    placement: { mode: "smart" },
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text(
        "https://jqygevcothenqfnergtk.supabase.co"
      ),
      NEXT_PUBLIC_SUPABASE_ANON_KEY: bindings.text(
        "sb_publishable_h89y_MQCdUm99dqyQulPFw_RwCCAJby"
      ),
    },
  }),
});
