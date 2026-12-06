import { NextResponse } from "next/server";
import { garde } from "@/lib/api";
import { fermerSession } from "@/lib/etudiants";

export async function POST(request: Request) {
  const refus = garde(request);
  if (refus) return refus;
  await fermerSession();
  return NextResponse.json({ status: "ok" });
}
