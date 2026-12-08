import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import type { CV } from "./cv-types";

// Modèle PDF du CV (A4, une colonne, sobre : lisible par les logiciels de
// tri de CV des recruteurs). Polices standard Helvetica : accents français
// pris en charge, aucune police à télécharger au moment du rendu.
//
// Une page de préférence : si le CV déborde, on le régénère avec une mise en
// page de plus en plus resserrée (police, interlignes, marges). Aucun contenu
// n'est jamais coupé : si même le niveau le plus dense déborde, le CV garde
// deux pages.

const INDIGO = "#3730a3";
const GRIS = "#4b5563";

type Densite = { police: number; interligne: number; margeV: number; margeH: number; section: number; bloc: number; nom: number };

const DENSITES: Densite[] = [
  { police: 10, interligne: 1.35, margeV: 36, margeH: 42, section: 14, bloc: 7, nom: 20 },
  { police: 9.5, interligne: 1.3, margeV: 30, margeH: 38, section: 11, bloc: 5, nom: 19 },
  { police: 9, interligne: 1.25, margeV: 26, margeH: 34, section: 9, bloc: 4, nom: 18 },
  { police: 8.5, interligne: 1.2, margeV: 22, margeH: 30, section: 7, bloc: 3, nom: 17 },
];

function styles(d: Densite) {
  const r = d.police / 10; // tailles secondaires proportionnelles
  return StyleSheet.create({
    page: { paddingVertical: d.margeV, paddingHorizontal: d.margeH, fontSize: d.police, fontFamily: "Helvetica", color: "#111827", lineHeight: d.interligne },
    // lineHeight explicite : hérité de la page, il faisait chevaucher le nom
    // et le titre en dessous.
    nom: { fontSize: d.nom, lineHeight: 1.2, fontFamily: "Helvetica-Bold", color: INDIGO },
    titre: { fontSize: 12 * r, lineHeight: 1.3, marginTop: 3, color: "#1f2937" },
    contact: { fontSize: 9 * r, color: GRIS, marginTop: 3 },
    section: { marginTop: d.section },
    sectionTitre: {
      fontSize: 10.5 * r,
      fontFamily: "Helvetica-Bold",
      color: INDIGO,
      textTransform: "uppercase",
      letterSpacing: 0.8,
      borderBottomWidth: 1,
      borderBottomColor: "#c7d2fe",
      paddingBottom: 2,
      marginBottom: Math.max(3, d.bloc - 1),
    },
    ligneTete: { flexDirection: "row", justifyContent: "space-between" },
    gras: { fontFamily: "Helvetica-Bold" },
    date: { fontSize: 9 * r, color: GRIS },
    sous: { fontSize: 9.5 * r, color: GRIS, marginBottom: 1 },
    puce: { flexDirection: "row", marginTop: 1 },
    puceSymbole: { width: 10 },
    puceTexte: { flex: 1 },
    bloc: { marginBottom: d.bloc },
  });
}

type Styles = ReturnType<typeof styles>;

// --- Nettoyage des répétitions (affichage uniquement) ----------------------

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** "CPGE de Thiès, Sénégal" + "Thiès, Sénégal" -> pas de lieu répété. */
const ligneLieu = (nom: string, lieu: string) =>
  [nom, lieu && !norm(nom).includes(norm(lieu)) ? lieu : ""].filter(Boolean).join(", ");

/** Détail d'une formation qui ne fait que répéter l'en-tête ("En cours"…). */
const detailUtile = (details: string, deja: string[]) => {
  const n = norm(details);
  return n && !norm(deja.join(" ")).includes(n) ? details : "";
};

/** Projets qui recopient une expérience déjà listée (même texte). */
function projetsSansDoublon(cv: CV) {
  const textesExp = new Set(cv.experiences.flatMap((e) => e.points.map(norm)).filter(Boolean));
  const titresExp = new Set(cv.experiences.map((e) => norm(e.entreprise)).filter(Boolean));
  return cv.projets.filter((p) => {
    const d = norm(p.description);
    return !(d && textesExp.has(d)) && !(titresExp.has(norm(p.titre)) && (!d || textesExp.has(d)));
  });
}

function Section({ s, titre, children }: { s: Styles; titre: string; children: React.ReactNode }) {
  return (
    <View style={s.section} wrap>
      <Text style={s.sectionTitre}>{titre}</Text>
      {children}
    </View>
  );
}

const periode = (a: string, b: string) => (a && a === b ? a : [a, b].filter(Boolean).join(" – "));

function CvDocument({ cv, s }: { cv: CV; s: Styles }) {
  const i = cv.identite;
  const contact = [i.email, i.telephone, i.ville, ...i.liens].filter(Boolean).join("  ·  ");
  const projets = projetsSansDoublon(cv);
  return (
    <Document title={i.nom ? `CV ${i.nom}` : "CV"} author={i.nom || undefined} creator="Stages au Maroc">
      <Page size="A4" style={s.page}>
        <Text style={s.nom}>{i.nom || "Votre nom"}</Text>
        {i.titre ? <Text style={s.titre}>{i.titre}</Text> : null}
        {contact ? <Text style={s.contact}>{contact}</Text> : null}

        {cv.profil ? (
          <Section s={s} titre="Profil">
            <Text>{cv.profil}</Text>
          </Section>
        ) : null}

        {cv.experiences.length ? (
          <Section s={s} titre="Expériences">
            {cv.experiences.map((e, k) => (
              <View key={k} style={s.bloc} wrap={false}>
                <View style={s.ligneTete}>
                  <Text style={s.gras}>{e.poste}</Text>
                  <Text style={s.date}>{periode(e.debut, e.fin)}</Text>
                </View>
                <Text style={s.sous}>{ligneLieu(e.entreprise, e.lieu)}</Text>
                {e.points.map((p, j) => (
                  <View key={j} style={s.puce}>
                    <Text style={s.puceSymbole}>•</Text>
                    <Text style={s.puceTexte}>{p}</Text>
                  </View>
                ))}
              </View>
            ))}
          </Section>
        ) : null}

        {projets.length ? (
          <Section s={s} titre="Projets">
            {projets.map((p, k) => (
              <View key={k} style={s.bloc} wrap={false}>
                <Text style={s.gras}>{p.titre}</Text>
                {p.description ? <Text>{p.description}</Text> : null}
                {p.technologies.length ? <Text style={s.sous}>{p.technologies.join(", ")}</Text> : null}
              </View>
            ))}
          </Section>
        ) : null}

        {cv.formations.length ? (
          <Section s={s} titre="Formation">
            {cv.formations.map((f, k) => {
              const lieu = ligneLieu(f.etablissement, f.lieu);
              const details = detailUtile(f.details, [f.diplome, lieu, f.debut, f.fin]);
              return (
                <View key={k} style={s.bloc} wrap={false}>
                  <View style={s.ligneTete}>
                    <Text style={s.gras}>{f.diplome}</Text>
                    <Text style={s.date}>{periode(f.debut, f.fin)}</Text>
                  </View>
                  {lieu ? <Text style={s.sous}>{lieu}</Text> : null}
                  {details ? <Text>{details}</Text> : null}
                </View>
              );
            })}
          </Section>
        ) : null}

        {cv.competences.length ? (
          <Section s={s} titre="Compétences">
            <Text>{cv.competences.join("  ·  ")}</Text>
          </Section>
        ) : null}

        {cv.langues.length ? (
          <Section s={s} titre="Langues">
            <Text>{cv.langues.map((l) => (l.niveau ? `${l.langue} (${l.niveau})` : l.langue)).join("  ·  ")}</Text>
          </Section>
        ) : null}

        {cv.certifications.length ? (
          <Section s={s} titre="Certifications">
            <Text>{cv.certifications.join("  ·  ")}</Text>
          </Section>
        ) : null}

        {cv.centres_interet.length ? (
          <Section s={s} titre="Centres d'intérêt">
            <Text>{cv.centres_interet.join("  ·  ")}</Text>
          </Section>
        ) : null}
      </Page>
    </Document>
  );
}

async function nombrePages(pdf: Buffer): Promise<number> {
  try {
    return (await getDocumentProxy(new Uint8Array(pdf))).numPages;
  } catch {
    return 1; // en cas de doute, on garde ce rendu
  }
}

export async function genererPdfCV(cv: CV): Promise<Buffer> {
  let pdf: Buffer | null = null;
  for (const d of DENSITES) {
    pdf = await renderToBuffer(<CvDocument cv={cv} s={styles(d)} />);
    if ((await nombrePages(pdf)) <= 1) return pdf;
  }
  // Même resserré, le CV dépasse une page : on garde la version la plus dense
  // plutôt que de supprimer du contenu.
  return pdf!;
}
