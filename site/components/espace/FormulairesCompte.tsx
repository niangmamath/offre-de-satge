"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { boutonPrincipal, champ, envoyer, Erreur } from "./ui";

const MDP_MIN = 8;

function message(data: Record<string, unknown>, defaut = "Une erreur est survenue.") {
  return typeof data.error === "string" ? data.error : defaut;
}

/** Saisie du code reçu par email (après inscription ou connexion non vérifiée). */
function EtapeCode({ email, suivant }: { email: string; suivant: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErreur("");
    const r = await envoyer("/api/compte/verifier", { email, code });
    setLoading(false);
    if (!r.ok) return setErreur(message(r.data));
    router.push(suivant);
    router.refresh();
  }

  async function renvoyer() {
    setErreur("");
    const r = await envoyer("/api/compte/renvoyer-code", { email });
    if (r.ok) setInfo("Un nouveau code vient d'être envoyé.");
    else setErreur(message(r.data));
  }

  return (
    <form onSubmit={valider} className="flex flex-col gap-4">
      <p className="text-sm text-gray-600">
        Un code à 6 chiffres a été envoyé à <span className="font-medium text-gray-900">{email}</span>. Il est
        valable 15 minutes.
      </p>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Code de confirmation
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className={`${champ} text-center text-lg font-semibold tracking-[0.3em]`}
        />
      </label>
      <Erreur message={erreur} />
      {info ? <p className="text-sm text-emerald-700">{info}</p> : null}
      <button type="submit" disabled={loading || code.length !== 6} className={boutonPrincipal}>
        {loading ? "Vérification…" : "Confirmer"}
      </button>
      <button type="button" onClick={renvoyer} className="text-sm text-indigo-600 hover:underline">
        Renvoyer un code
      </button>
    </form>
  );
}

export function FormulaireInscription({ suivant }: { suivant: string }) {
  const [email, setEmail] = useState("");
  const [nom, setNom] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [consentement, setConsentement] = useState(false);
  const [piege, setPiege] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);
  const [codeEnvoye, setCodeEnvoye] = useState(false);

  async function inscrire(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErreur("");
    const r = await envoyer("/api/compte/inscription", { email, nom, motDePasse, consentement, site_web: piege });
    setLoading(false);
    if (!r.ok) return setErreur(message(r.data));
    setCodeEnvoye(true);
  }

  if (codeEnvoye) return <EtapeCode email={email} suivant={suivant} />;

  return (
    <form onSubmit={inscrire} className="flex flex-col gap-4">
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-label="Ne pas remplir ce champ"
        value={piege}
        onChange={(e) => setPiege(e.target.value)}
        className="absolute -left-[9999px] h-0 w-0"
      />
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Prénom et nom <span className="text-xs text-gray-500">(facultatif)</span>
        <input value={nom} onChange={(e) => setNom(e.target.value)} maxLength={120} autoComplete="name" className={champ} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Email
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={champ} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Mot de passe <span className="text-xs text-gray-500">({MDP_MIN} caractères minimum)</span>
        <input
          type="password"
          required
          minLength={MDP_MIN}
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          autoComplete="new-password"
          className={champ}
        />
      </label>
      <label className="flex items-start gap-2 text-sm text-gray-600">
        <input
          type="checkbox"
          required
          checked={consentement}
          onChange={(e) => setConsentement(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-indigo-600"
        />
        <span>
          J&apos;accepte que mes CV soient conservés dans mon compte et analysés par une IA (service Groq) pour les
          adapter aux offres. Je peux les supprimer à tout moment.{" "}
          <Link href="/politique-confidentialite" className="text-indigo-600 underline">
            En savoir plus
          </Link>
        </span>
      </label>
      <Erreur message={erreur} />
      <button type="submit" disabled={loading} className={boutonPrincipal}>
        {loading ? "Création…" : "Créer mon compte"}
      </button>
      <p className="text-center text-sm text-gray-600">
        Déjà un compte ?{" "}
        <Link href={`/connexion?suivant=${encodeURIComponent(suivant)}`} className="font-medium text-indigo-600 hover:underline">
          Se connecter
        </Link>
      </p>
    </form>
  );
}

export function FormulaireConnexion({ suivant }: { suivant: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);
  const [aVerifier, setAVerifier] = useState(false);

  async function connecter(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErreur("");
    const r = await envoyer("/api/compte/connexion", { email, motDePasse });
    setLoading(false);
    if (r.ok) {
      router.push(suivant);
      router.refresh();
      return;
    }
    if (r.data.non_verifie) {
      await envoyer("/api/compte/renvoyer-code", { email });
      setAVerifier(true);
      return;
    }
    setErreur(message(r.data));
  }

  if (aVerifier) return <EtapeCode email={email} suivant={suivant} />;

  return (
    <form onSubmit={connecter} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Email
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={champ} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Mot de passe
        <input
          type="password"
          required
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          autoComplete="current-password"
          className={champ}
        />
      </label>
      <Erreur message={erreur} />
      <button type="submit" disabled={loading} className={boutonPrincipal}>
        {loading ? "Connexion…" : "Se connecter"}
      </button>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/mot-de-passe-oublie" className="text-indigo-600 hover:underline">
          Mot de passe oublié ?
        </Link>
        <Link href={`/inscription?suivant=${encodeURIComponent(suivant)}`} className="font-medium text-indigo-600 hover:underline">
          Créer un compte
        </Link>
      </div>
    </form>
  );
}

export function FormulaireMotDePasseOublie() {
  const [email, setEmail] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const [loading, setLoading] = useState(false);

  async function demander(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErreur("");
    const r = await envoyer("/api/compte/mot-de-passe-oublie", { email });
    setLoading(false);
    if (!r.ok) return setErreur(message(r.data));
    setEnvoye(true);
  }

  if (envoye)
    return (
      <p className="text-sm text-gray-700">
        Si un compte existe pour <span className="font-medium">{email}</span>, un lien de réinitialisation vient
        d&apos;être envoyé. Il est valable 1 heure.
      </p>
    );

  return (
    <form onSubmit={demander} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Email du compte
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={champ} />
      </label>
      <Erreur message={erreur} />
      <button type="submit" disabled={loading} className={boutonPrincipal}>
        {loading ? "Envoi…" : "Recevoir un lien"}
      </button>
    </form>
  );
}

export function FormulaireReinitialisation({ jeton }: { jeton: string }) {
  const router = useRouter();
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState("");
  const [loading, setLoading] = useState(false);

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    if (motDePasse !== confirmation) return setErreur("Les deux mots de passe ne correspondent pas.");
    setLoading(true);
    setErreur("");
    const r = await envoyer("/api/compte/reinitialiser", { jeton, motDePasse });
    setLoading(false);
    if (!r.ok) return setErreur(message(r.data));
    router.push("/connexion?reinitialise=1");
  }

  return (
    <form onSubmit={valider} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Nouveau mot de passe <span className="text-xs text-gray-500">({MDP_MIN} caractères minimum)</span>
        <input type="password" required minLength={MDP_MIN} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoComplete="new-password" className={champ} />
      </label>
      <label className="flex flex-col gap-1 text-sm text-gray-700">
        Confirmer le mot de passe
        <input type="password" required minLength={MDP_MIN} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="new-password" className={champ} />
      </label>
      <Erreur message={erreur} />
      <button type="submit" disabled={loading || !jeton} className={boutonPrincipal}>
        {loading ? "Enregistrement…" : "Changer mon mot de passe"}
      </button>
    </form>
  );
}
