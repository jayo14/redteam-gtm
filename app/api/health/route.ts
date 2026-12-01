import { NextResponse } from "next/server";
import { defaultProviders } from "@/lib/providers/router";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Diagnostic endpoint for judges and operators.
 *
 * Reports which free tiers are configured and which model IDs will be tried
 * first. Deliberately does NOT call the providers: a public endpoint that burns
 * free-tier quota on every poll is its own outage. Absence of a key is a valid,
 * fully supported state — the deterministic engine covers it.
 */
export async function GET() {
  const providers = defaultProviders().map((provider) => ({
    id: provider.id,
    label: provider.label,
    configured: Boolean(provider.apiKey),
    models: provider.models,
  }));

  const configured = providers.filter((provider) => provider.configured);

  return NextResponse.json({
    ok: true,
    mode:
      configured.length === 0
        ? "deterministic-only"
        : configured.length === providers.length
          ? "full-chain"
          : "partial-chain",
    fallbackEngine: "available",
    estimatedCostUsd: 0,
    providers,
  });
}
