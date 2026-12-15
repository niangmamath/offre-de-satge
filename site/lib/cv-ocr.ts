import { tmpdir } from "node:os";
import path from "node:path";
import { getDocumentProxy, renderPageAsImage } from "unpdf";

// Lecture des CV PDF sans texte exploitable : PDF scanné, exporté « en image »
// ou dont le texte a été vectorisé (fréquent avec Canva). On dessine les
// premières pages en PNG puis Tesseract (OCR local, sans quota) les lit.
// Un modèle de vision Groq a été écarté : son quota gratuit (1 000 jetons de
// sortie par minute) ne suffit pas pour une seule page de CV.

const PAGES_MAX = 2;

type Lecteur = { recognize: (img: Buffer) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> };

/** Texte des premières pages d'un PDF lu par OCR ; "" en cas d'échec. */
export async function texteParOCR(pdf: Buffer): Promise<string> {
  let lecteur: Lecteur | null = null;
  try {
    const doc = await getDocumentProxy(new Uint8Array(pdf));
    const { createWorker } = await import("tesseract.js");
    // Modèles de langue téléchargés au premier appel puis mis en cache
    // (seul le dossier temporaire est inscriptible sur Vercel).
    lecteur = (await createWorker(["fra", "eng"], undefined, { cachePath: path.join(tmpdir(), "tesseract") })) as unknown as Lecteur;
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, PAGES_MAX); n++) {
      const png = await renderPageAsImage(doc, n, { canvasImport: () => import("@napi-rs/canvas"), scale: 2 });
      const { data } = await lecteur.recognize(Buffer.from(png));
      pages.push(data.text);
    }
    return pages
      .join("\n\n")
      .replace(/^[«•·]\s*/gm, "- ") // puces lues comme « ou •
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } catch (e) {
    console.error("[cv-ocr] lecture par OCR impossible :", e instanceof Error ? e.message : e);
    return "";
  } finally {
    await lecteur?.terminate().catch(() => {});
  }
}
