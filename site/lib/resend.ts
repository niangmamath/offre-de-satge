// Envoi par l'API Resend (https://resend.com/docs/api-reference/emails/send-email),
// au nom de « Stages au Maroc », pour les messages écrits depuis l'admin.
//
// Variables (Vercel) :
// - RESEND_API_KEY : clé API Resend (re_…)
// - RESEND_FROM    : expéditeur sur un domaine VÉRIFIÉ dans Resend,
//                    ex. « Stages au Maroc <contact@mondomaine.ma> »
// - RESEND_REPLY_TO (facultatif) : adresse qui reçoit les réponses des
//                    étudiants (sinon CONTACT_EMAIL).

export class ResendNonConfigure extends Error {}

export function resendConfigure(): boolean {
  return !!(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
}

export async function envoyerViaResend(m: {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}): Promise<{ id: string }> {
  const cle = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!cle || !from) throw new ResendNonConfigure("RESEND_API_KEY ou RESEND_FROM absente");
  const replyTo = process.env.RESEND_REPLY_TO || process.env.CONTACT_EMAIL;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [m.to],
      subject: m.subject,
      text: m.text,
      html: m.html,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(m.headers ? { headers: m.headers } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const corps = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok || !corps.id) throw new Error(`Resend ${res.status} : ${corps.message ?? "erreur inconnue"}`);
  return { id: corps.id };
}
