import { limiteAtteinte } from "./limites";

// Client minimal de l'API Groq (compatible OpenAI, /chat/completions), sans SDK.
// - Modèle réglable : GROQ_MODEL (défaut openai/gpt-oss-20b), avec repli
//   GROQ_MODEL_SECOURS si le modèle principal est retiré (404).
// - Réponse JSON garantie par un schéma strict (response_format json_schema).
// - Erreurs classées : "reessayable" (429, 5xx, délai dépassé) -> la file de
//   traitement replanifie ; sinon échec définitif de la tâche. Sur 429, le
//   délai demandé par Groq (retry-after) est transmis à la file.
// - Plafond global d'appels par jour (IA_QUOTA_JOUR) pour borner la facture.

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DELAI_MS = 110_000;

export class IAErreur extends Error {
  constructor(
    message: string,
    public reessayable: boolean,
    /** Limite de débit : délai d'attente demandé (s). Ne compte pas comme un échec. */
    public attenteS: number | null = null,
    /** Message à montrer à l'étudiant (sinon message générique). */
    public messageVisible: string | null = null
  ) {
    super(message);
  }
}

export function iaConfiguree(): boolean {
  return !!process.env.GROQ_API_KEY;
}

/** Convertit un schéma simplifié en schéma strict : tous les champs requis
 * et aucun champ supplémentaire (exigé par le mode strict). Les champs
 * absents du CV reviennent vides ("" ou []), ce que normaliserCV gère. */
type Schema = { type: string; properties?: Record<string, Schema>; items?: Schema };
function strict(s: Schema): object {
  if (s.type === "object" && s.properties) {
    const props = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, strict(v)]));
    return { type: "object", properties: props, required: Object.keys(props), additionalProperties: false };
  }
  if (s.type === "array" && s.items) return { type: "array", items: strict(s.items) };
  return { type: s.type };
}

function attenteDepuis(res: Response): number {
  const brut = Number(res.headers.get("retry-after"));
  return Number.isFinite(brut) && brut > 0 ? Math.min(Math.ceil(brut), 300) : 20;
}

async function appelerModele(
  modele: string,
  instructionSysteme: string,
  consigne: string,
  schema: object,
  effort: "low" | "medium" | "high"
): Promise<unknown> {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_MS);
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      signal: controleur.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GROQ_API_KEY ?? ""}`,
      },
      body: JSON.stringify({
        model: modele,
        messages: [
          { role: "system", content: instructionSysteme },
          { role: "user", content: consigne },
        ],
        response_format: { type: "json_schema", json_schema: { name: "reponse", strict: true, schema } },
        temperature: 0.3,
        max_completion_tokens: Number(process.env.GROQ_MAX_TOKENS || 4000),
        // gpt-oss est un modèle « qui réfléchit » ; l'effort se règle (ignoré sinon).
        ...(modele.includes("gpt-oss") ? { reasoning_effort: effort } : {}),
      }),
    });
  } catch (e) {
    const delai = e instanceof Error && e.name === "AbortError";
    throw new IAErreur(delai ? "Délai dépassé (Groq)" : "Réseau indisponible (Groq)", true);
  } finally {
    clearTimeout(minuteur);
  }

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    if (res.status === 404) throw new IAErreur(`MODELE_INTROUVABLE ${modele}`, false);
    if (res.status === 429) throw new IAErreur(`Groq 429 : ${detail}`, true, attenteDepuis(res));
    if (res.status === 413) {
      throw new IAErreur(
        `Groq 413 (requête trop longue) : ${detail}`,
        false,
        null,
        "Le CV ou l'offre est trop long pour être traité. Raccourcissez le texte de l'offre puis réessayez."
      );
    }
    throw new IAErreur(`Groq HTTP ${res.status} : ${detail}`, res.status >= 500);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  };
  const choix = data.choices?.[0];
  if (choix?.message?.refusal) throw new IAErreur(`Refus du modèle : ${choix.message.refusal}`, false);
  const texte = choix?.message?.content ?? "";
  if (!texte) {
    // "length" : réflexion trop longue, souvent passager -> on retente.
    throw new IAErreur(`Réponse Groq vide (${choix?.finish_reason ?? "inconnue"})`, true);
  }
  try {
    return JSON.parse(texte);
  } catch {
    throw new IAErreur("JSON invalide renvoyé par Groq", true);
  }
}

/** Appel principal : vérifie le plafond quotidien, tente le modèle principal
 * puis le modèle de secours s'il n'existe plus. `schema` au format simplifié
 * (type/properties/items), rendu strict automatiquement. */
export async function genererJSON(
  instructionSysteme: string,
  consigne: string,
  schema: Schema,
  effort: "low" | "medium" | "high" = "low"
): Promise<unknown> {
  if (!iaConfiguree()) throw new IAErreur("GROQ_API_KEY non configurée", false);
  const quota = Number(process.env.IA_QUOTA_JOUR || 3000);
  if (await limiteAtteinte("ia:jour", quota, 86_400)) {
    throw new IAErreur("Quota quotidien d'appels IA atteint", true, 3600);
  }
  const schemaStrict = strict(schema);
  const principal = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  const secours = process.env.GROQ_MODEL_SECOURS || "openai/gpt-oss-120b";
  try {
    return await appelerModele(principal, instructionSysteme, consigne, schemaStrict, effort);
  } catch (e) {
    if (e instanceof IAErreur && e.message.startsWith("MODELE_INTROUVABLE") && secours !== principal) {
      console.error(`[ia] modèle ${principal} introuvable, repli sur ${secours}`);
      return await appelerModele(secours, instructionSysteme, consigne, schemaStrict, effort);
    }
    throw e;
  }
}

export type { Schema as SchemaIA };
