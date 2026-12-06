import { NextResponse, after } from "next/server";
import { chaine, erreur, garde, lireJson } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { enregistrerContenu, lireDocument, supprimerDocument, traiterFile } from "@/lib/cv";

export const maxDuration = 300;

const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(_req: Request, ctx: RouteContext<"/api/cv/[id]">) {
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id)) return erreur("Document introuvable.", 404);
  const doc = await lireDocument(e.id, id);
  if (!doc) return erreur("Document introuvable.", 404);
  // Document pas encore traité : chaque consultation relance la file, ce qui
  // reprend aussi une tâche abandonnée par une instance arrêtée.
  if (doc.statut === "en_attente" || doc.statut === "en_cours") after(() => traiterFile());
  return NextResponse.json(doc, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request, ctx: RouteContext<"/api/cv/[id]">) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  const b = await lireJson(request);
  if (!b || !b.contenu || typeof b.contenu !== "object") return erreur("Contenu invalide.");
  if (JSON.stringify(b.contenu).length > 100_000) return erreur("CV trop volumineux.");
  const ok = await enregistrerContenu(e.id, id, b.contenu, chaine(b.titre, 200));
  if (!ok) return erreur("Document introuvable ou pas encore prêt.", 404);
  return NextResponse.json({ status: "ok" });
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/cv/[id]">) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  if (!UUID.test(id) || !(await supprimerDocument(e.id, id))) return erreur("Document introuvable.", 404);
  return NextResponse.json({ status: "ok" });
}
