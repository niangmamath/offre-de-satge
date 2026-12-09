import { NextResponse } from "next/server";
import { executerRelances } from "@/lib/relances";
import { soumettreNouveautes } from "@/lib/indexnow";

export const maxDuration = 300;

/** Relances email quotidiennes (cron Vercel, cf. vercel.json). */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const bilan = await executerRelances();
  console.log("[relances]", JSON.stringify(bilan));
  // Même cron quotidien (après le scraping de 6 h) : nouvelles offres
  // signalées aux moteurs via IndexNow. Un échec ne bloque pas les relances.
  const indexnow = await soumettreNouveautes().catch((e) => ({ erreur: String(e) }));
  console.log("[indexnow]", JSON.stringify(indexnow));
  return NextResponse.json({ status: "ok", ...bilan, indexnow });
}
