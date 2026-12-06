import { NextResponse, after } from "next/server";
import { erreur, garde } from "@/lib/api";
import { etudiantCourant } from "@/lib/etudiants";
import { relancerDocument, traiterFile } from "@/lib/cv";

export const maxDuration = 300;

export async function POST(request: Request, ctx: RouteContext<"/api/cv/[id]/relancer">) {
  const refus = garde(request);
  if (refus) return refus;
  const e = await etudiantCourant();
  if (!e) return erreur("Non connecté.", 401);
  const { id } = await ctx.params;
  if (!(await relancerDocument(e.id, id))) return erreur("Ce document ne peut pas être relancé.", 400);
  after(() => traiterFile());
  return NextResponse.json({ status: "ok" });
}
