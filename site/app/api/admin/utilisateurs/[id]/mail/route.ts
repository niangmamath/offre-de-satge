import { NextResponse } from "next/server";
import { estAuthentifie } from "@/lib/admin";
import { origineValide } from "@/lib/limites";
import { ficheUtilisateur } from "@/lib/admin-utilisateurs";
import { cadre } from "@/lib/mails-etudiants";
import { lienDesinscription, noterMessageManuel } from "@/lib/relances";
import { envoyerViaResend, resendConfigure } from "@/lib/resend";
import { fromAddress, getTransport } from "@/lib/mailer";

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Texte brut -> HTML : paragraphes, retours à la ligne, liens cliquables. */
function versHtml(texte: string): string {
  return texte
    .trim()
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="color:#111827;font-size:14px;line-height:1.55;margin:0 0 12px;">${echapper(p)
          .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#4338ca;">$1</a>')
          .replace(/\n/g, "<br>")}</p>`
    )
    .join("");
}

/** Message personnalisé à un étudiant, envoyé via Resend au nom du site. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!origineValide(request)) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  if (!(await estAuthentifie())) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const { id } = await ctx.params;
  let body: { sujet?: unknown; message?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }
  const sujet = typeof body.sujet === "string" ? body.sujet.trim().slice(0, 200) : "";
  const message = typeof body.message === "string" ? body.message.replace(/\r/g, "").trim().slice(0, 8000) : "";
  if (!sujet || !message) return NextResponse.json({ error: "Objet et message requis." }, { status: 400 });

  const f = await ficheUtilisateur(id);
  if (!f) return NextResponse.json({ error: "Étudiant introuvable" }, { status: 404 });
  if (f.u.relances_ok === false) {
    return NextResponse.json({ error: "Cet étudiant s'est désinscrit des emails : envoi refusé." }, { status: 409 });
  }

  const desinscription = lienDesinscription(id);
  const pied = `Vous recevez cet email car vous avez un compte sur Stages au Maroc. Une question, un problème ? Répondez simplement à ce message. <a href="${desinscription}" style="color:#999;">Ne plus recevoir ces emails</a>.`;
  const mail = {
    to: f.u.email,
    subject: sujet,
    text: `${message}\n\n--\nNe plus recevoir ces emails : ${desinscription}`,
    html: cadre(echapper(sujet), versHtml(message), pied),
    headers: { "List-Unsubscribe": `<${desinscription}>` },
  };
  try {
    // Resend s'il est configuré (domaine vérifié), sinon le SMTP du site.
    if (resendConfigure()) {
      await envoyerViaResend(mail);
    } else {
      const t = getTransport();
      if (!t) {
        return NextResponse.json(
          { error: "Aucun envoi configuré : ajoutez RESEND_API_KEY + RESEND_FROM, ou les variables SMTP, dans Vercel." },
          { status: 503 }
        );
      }
      const replyTo = process.env.RESEND_REPLY_TO || process.env.CONTACT_EMAIL;
      await t.sendMail({ ...mail, from: fromAddress(), ...(replyTo ? { replyTo } : {}) });
    }
    await noterMessageManuel(id);
    return NextResponse.json({ status: "ok", via: resendConfigure() ? "resend" : "smtp" });
  } catch (e) {
    console.error("[admin mail]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Échec de l'envoi" }, { status: 502 });
  }
}
