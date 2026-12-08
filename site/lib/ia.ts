import { limiteAtteinte } from "./limites";

// Client minimal de l'API Groq (compatible OpenAI, /chat/completions), sans SDK.
// - Plusieurs modèles : GROQ_MODEL (défaut openai/gpt-oss-20b) puis
//   GROQ_MODELS_SECOURS (défaut openai/gpt-oss-120b, liste séparée par des
//   virgules). Les limites de débit de Groq sont comptées PAR MODÈLE : si
//   l'un est saturé (429) ou retiré (404), on passe aussitôt au suivant, ce
//   qui multiplie la capacité quand plusieurs étudiants arrivent en même temps.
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
  effort: "low" | "medium" | "high",
  maxTokens?: number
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
        max_completion_tokens: maxTokens ?? Number(process.env.GROQ_MAX_TOKENS || 4000),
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
    // Sortie qui ne respecte pas le schéma : aléatoire, un nouvel essai
    // (ou l'autre modèle) passe en général.
    // Réponse tronquée (réflexion + JSON plus longs que le plafond) : idem.
    if (res.status === 400 && (detail.includes("json_validate_failed") || detail.includes("max completion tokens")))
      throw new IAErreur(`JSON_INVALIDE ${modele} (schéma non respecté)`, true);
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
    throw new IAErreur(`JSON_INVALIDE ${modele} (réponse illisible)`, true);
  }
}

/** Modèles à essayer dans l'ordre. */
function modeles(prefere?: string): string[] {
  const principal = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
  const secours = (process.env.GROQ_MODELS_SECOURS ?? process.env.GROQ_MODEL_SECOURS ?? "openai/gpt-oss-120b")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  // `prefere` : modèle à essayer d'abord pour une tâche exigeante (les autres
  // restent en secours si celui-ci est saturé).
  return [...new Set([...(prefere ? [prefere] : []), principal, ...secours])];
}

/** Appel principal : vérifie le plafond quotidien, puis essaie les modèles
 * dans l'ordre tant qu'ils sont saturés (429) ou introuvables (404). Si tous
 * sont saturés, l'erreur porte le plus court délai d'attente demandé.
 * `schema` au format simplifié (type/properties/items), rendu strict. */
export async function genererJSON(
  instructionSysteme: string,
  consigne: string,
  schema: Schema,
  effort: "low" | "medium" | "high" = "low",
  prefere?: string,
  /** Plafond de la réponse (réflexion comprise), pour les sorties longues. */
  maxTokens?: number
): Promise<unknown> {
  if (!iaConfiguree()) throw new IAErreur("GROQ_API_KEY non configurée", false);
  const quota = Number(process.env.IA_QUOTA_JOUR || 3000);
  if (await limiteAtteinte("ia:jour", quota, 86_400)) {
    throw new IAErreur("Quota quotidien d'appels IA atteint", true, 3600);
  }
  const schemaStrict = strict(schema);
  let attenteMin: number | null = null;
  let derniere: unknown = null;
  for (const modele of modeles(prefere)) {
    try {
      return await appelerModele(modele, instructionSysteme, consigne, schemaStrict, effort, maxTokens);
    } catch (e) {
      if (!(e instanceof IAErreur)) throw e;
      if (e.message.startsWith("MODELE_INTROUVABLE")) {
        console.error(`[ia] modèle ${modele} introuvable, essai du suivant`);
        derniere = e;
        continue;
      }
      if (e.message.startsWith("JSON_INVALIDE")) {
        console.warn(`[ia] ${e.message}, essai du suivant`);
        derniere = e;
        continue;
      }
      if (e.attenteS !== null) {
        console.warn(`[ia] ${modele} saturé (attente ${e.attenteS} s), essai du suivant`);
        attenteMin = attenteMin === null ? e.attenteS : Math.min(attenteMin, e.attenteS);
        derniere = e;
        continue;
      }
      throw e;
    }
  }
  if (attenteMin !== null) throw new IAErreur("Tous les modèles Groq sont saturés", true, attenteMin);
  throw derniere ?? new IAErreur("Aucun modèle Groq disponible", false);
}

export type { Schema as SchemaIA };
