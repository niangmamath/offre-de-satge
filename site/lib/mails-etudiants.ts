import { getTransport, fromAddress, logoSvg } from "./mailer";
import { siteUrl } from "./site-url";

// Mails du compte étudiant. Lèvent une exception si l'envoi échoue :
// l'appelant décide quoi répondre (ne jamais prétendre qu'un code est parti).

export function cadre(titre: string, corps: string, piedDePage?: string): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;">
      <h2 style="color:#4338ca;">${logoSvg("#4338ca")}Stages au Maroc</h2>
      <h3 style="color:#111827;margin:0 0 12px;">${titre}</h3>
      ${corps}
      <p style="color:#999;font-size:12px;margin-top:24px;">${piedDePage ?? "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message."}</p>
    </div>`;
}

export async function envoyerCodeVerification(email: string, code: string): Promise<void> {
  const t = getTransport();
  if (!t) throw new Error("SMTP non configuré");
  await t.sendMail({
    from: fromAddress(),
    to: email,
    subject: `${code} — confirmez votre compte Stages au Maroc`,
    text: `Votre code de confirmation : ${code} (valable 15 minutes).`,
    html: cadre(
      "Confirmez votre adresse email",
      `<p>Voici votre code pour activer votre espace « Adapter mon CV » :</p>
       <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;color:#4338ca;margin:20px 0;">${code}</p>
       <p style="color:#666;font-size:13px;">Ce code est valable 15 minutes.</p>`
    ),
  });
}

export async function envoyerLienReinitialisation(email: string, jeton: string): Promise<void> {
  const t = getTransport();
  if (!t) throw new Error("SMTP non configuré");
  const lien = `${siteUrl}/reinitialiser-mot-de-passe?jeton=${encodeURIComponent(jeton)}`;
  await t.sendMail({
    from: fromAddress(),
    to: email,
    subject: "Réinitialisation de votre mot de passe — Stages au Maroc",
    text: `Pour choisir un nouveau mot de passe (lien valable 1 heure) : ${lien}`,
    html: cadre(
      "Réinitialiser votre mot de passe",
      `<p>Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Le lien est valable 1 heure.</p>
       <a href="${lien}" style="display:block;text-align:center;margin:20px 0;background:linear-gradient(135deg,#4338ca,#7c3aed);color:#fff;padding:12px;border-radius:999px;text-decoration:none;font-weight:600;font-size:14px;">Choisir un nouveau mot de passe</a>`
    ),
  });
}
