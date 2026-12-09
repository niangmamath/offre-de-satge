import { getOffres } from "./db";
import { siteUrl } from "./site-url";

// IndexNow (https://www.indexnow.org) : signale les nouvelles pages à Bing,
// Yandex, Seznam… en une requête. L'index de Bing alimente aussi la recherche
// web de ChatGPT et de Copilot : une offre y apparaît en quelques heures au
// lieu d'attendre le passage du robot.
//
// La clé n'est pas un secret : elle doit être publique, dans
// public/<clé>.txt (preuve que le site nous appartient).
const CLE = "c28746c3e3079ef7e8bc73e02db73e31";

/** Soumet les offres détectées depuis `heures` heures + les pages de liste. */
export async function soumettreNouveautes(heures = 30): Promise<{ envoyees: number; statut: number | null }> {
  const hote = new URL(siteUrl).host;
  if (hote.startsWith("localhost")) return { envoyees: 0, statut: null };
  const depuis = Date.now() - heures * 3600_000;
  const offres = (await getOffres()) ?? [];
  const urls = [
    `${siteUrl}/`,
    `${siteUrl}/nouveautes`,
    ...offres.filter((o) => new Date(o.premiere_detection).getTime() >= depuis).map((o) => `${siteUrl}/offre/${o.slug}`),
  ].slice(0, 10_000);
  if (urls.length <= 2) return { envoyees: 0, statut: null }; // rien de neuf
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: hote, key: CLE, keyLocation: `${siteUrl}/${CLE}.txt`, urlList: urls }),
    signal: AbortSignal.timeout(15_000),
  });
  return { envoyees: urls.length, statut: res.status };
}
