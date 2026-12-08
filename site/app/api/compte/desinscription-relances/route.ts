import { NextResponse } from "next/server";
import { desinscrireRelances } from "@/lib/relances";
import { siteUrl } from "@/lib/site-url";

/** Formulaire de la page /desinscription-relances (lien signé des emails). */
export async function POST(request: Request) {
  let e = "";
  let t = "";
  try {
    const f = await request.formData();
    e = String(f.get("e") ?? "");
    t = String(f.get("t") ?? "");
  } catch {
    /* corps invalide */
  }
  const ok = await desinscrireRelances(e, t).catch(() => false);
  return NextResponse.redirect(`${siteUrl}/desinscription-relances?etat=${ok ? "ok" : "erreur"}`, 303);
}
