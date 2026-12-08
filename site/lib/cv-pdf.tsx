import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { getDocumentProxy } from "unpdf";
import { SECTIONS_DEFAUT, sectionLibre, sectionsOrdonnees, type CleSection, type CV } from "./cv-types";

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
    sectionLiee: { marginTop: Math.max(2, d.bloc - 2) },
    ligne: { marginTop: 1 },
    titreBloc: { flex: 1, paddingRight: 8 },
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

/** Projets qui recopient une expérience déjà listée : même texte, ou même
 * nom (le projet figure comme "entreprise" de l'expérience ; l'IA reformule
 * souvent la description, d'où la comparaison sur le nom). */
function projetsSansDoublon(cv: CV) {
  const textesExp = new Set(cv.experiences.flatMap((e) => e.points.map(norm)).filter(Boolean));
  // Égalité stricte : un préfixe commun ("Projet personnel…") ne suffit pas.
  const nomsExp = new Set(cv.experiences.map((e) => norm(e.entreprise)).filter((n) => n.length >= 4));
  const memeNom = (t: string) => nomsExp.has(t);
  return cv.projets.filter((p) => {
    const d = norm(p.description);
    return !(d && textesExp.has(d)) && !memeNom(norm(p.titre));
  });
}

function Section({ s, titre, children }: { s: Styles; titre: string; children: React.ReactNode }) {
  // Titre vide : section rattachée à la précédente (ex. « Certifications : »
  // sous la Formation), affichée à la suite, sans en-tête.
  return (
    <View style={titre ? s.section : s.sectionLiee} wrap>
      {titre ? <Text style={s.sectionTitre}>{titre}</Text> : null}
      {children}
    </View>
  );
}

/** Ligne « Étiquette : contenu » (catégorie de compétences, section rattachée). */
function Ligne({ s, etiquette, texte }: { s: Styles; etiquette?: string; texte: string }) {
  return (
    <Text style={s.ligne}>
      {etiquette ? <Text style={s.gras}>{etiquette} : </Text> : null}
      {texte}
    </Text>
  );
}

const periode = (a: string, b: string) => (a && a === b ? a : [a, b].filter(Boolean).join(" – "));
const SEP = "  ·  ";
const LIBELLE = Object.fromEntries(SECTIONS_DEFAUT.map((x) => [x.cle, x.titre])) as Record<CleSection, string>;

function contenuSection(cv: CV, s: Styles, cle: CleSection, etiquette: string | undefined): React.ReactNode {
  const libre = sectionLibre(cv, cle);
  if (cle.startsWith("autre:")) {
    if (!libre?.elements.length) return null;
    // Liste simple (éléments réduits à un titre) : une ligne. Sinon, blocs.
    if (libre.elements.every((el) => !el.sous_titre && !el.date && !el.points.length)) {
      return <Ligne s={s} etiquette={etiquette} texte={libre.elements.map((el) => el.titre).join(SEP)} />;
    }
    return libre.elements.map((el, k) => (
      <View key={k} style={s.bloc} wrap={false}>
        {el.titre || el.date ? (
          <View style={s.ligneTete}>
            <Text style={[s.gras, s.titreBloc]}>{el.titre}</Text>
            <Text style={s.date}>{el.date}</Text>
          </View>
        ) : null}
        {el.sous_titre ? <Text style={s.sous}>{el.sous_titre}</Text> : null}
        {el.points.map((p, j) => (
          <View key={j} style={s.puce}>
            <Text style={s.puceSymbole}>•</Text>
            <Text style={s.puceTexte}>{p}</Text>
          </View>
        ))}
      </View>
    ));
  }
  switch (cle) {
    case "profil":
      return cv.profil ? <Text>{cv.profil}</Text> : null;
    case "experiences":
      return cv.experiences.length
        ? cv.experiences.map((e, k) => (
            <View key={k} style={s.bloc} wrap={false}>
              {/* Sans intitulé de poste, l'entreprise (ou le projet) sert de titre. */}
              <View style={s.ligneTete}>
                <Text style={[s.gras, s.titreBloc]}>{e.poste || e.entreprise}</Text>
                <Text style={s.date}>{periode(e.debut, e.fin)}</Text>
              </View>
              {(e.poste ? ligneLieu(e.entreprise, e.lieu) : e.lieu) ? (
                <Text style={s.sous}>{e.poste ? ligneLieu(e.entreprise, e.lieu) : e.lieu}</Text>
              ) : null}
              {e.points.map((p, j) => (
                <View key={j} style={s.puce}>
                  <Text style={s.puceSymbole}>•</Text>
                  <Text style={s.puceTexte}>{p}</Text>
                </View>
              ))}
            </View>
          ))
        : null;
    case "projets": {
      const projets = projetsSansDoublon(cv);
      return projets.length
        ? projets.map((p, k) => (
            <View key={k} style={s.bloc} wrap={false}>
              <Text style={s.gras}>{p.titre}</Text>
              {p.description ? <Text>{p.description}</Text> : null}
              {p.technologies.length ? <Text style={s.sous}>{p.technologies.join(", ")}</Text> : null}
            </View>
          ))
        : null;
    }
    case "formations":
      return cv.formations.length
        ? cv.formations.map((f, k) => {
            const lieu = ligneLieu(f.etablissement, f.lieu);
            const details = detailUtile(f.details, [f.diplome, lieu, f.debut, f.fin]);
            return (
              <View key={k} style={s.bloc} wrap={false}>
                <View style={s.ligneTete}>
                  <Text style={[s.gras, s.titreBloc]}>{f.diplome}</Text>
                  <Text style={s.date}>{periode(f.debut, f.fin)}</Text>
                </View>
                {lieu ? <Text style={s.sous}>{lieu}</Text> : null}
                {details ? <Text>{details}</Text> : null}
              </View>
            );
          })
        : null;
    case "competences":
      if (cv.groupes_competences.length) {
        return cv.groupes_competences.map((g, k) => <Ligne key={k} s={s} etiquette={g.nom} texte={g.items.join(SEP)} />);
      }
      return cv.competences.length ? <Ligne s={s} etiquette={etiquette} texte={cv.competences.join(SEP)} /> : null;
    case "langues":
      return cv.langues.length ? (
        <Ligne s={s} etiquette={etiquette} texte={cv.langues.map((l) => (l.niveau ? `${l.langue} (${l.niveau})` : l.langue)).join(SEP)} />
      ) : null;
    case "certifications":
      return cv.certifications.length ? <Ligne s={s} etiquette={etiquette} texte={cv.certifications.join(SEP)} /> : null;
    case "centres_interet":
      return cv.centres_interet.length ? <Ligne s={s} etiquette={etiquette} texte={cv.centres_interet.join(SEP)} /> : null;
  }
}

function CvDocument({ cv, s }: { cv: CV; s: Styles }) {
  const i = cv.identite;
  const contact = [i.email, i.telephone, i.ville, ...i.liens].filter(Boolean).join(SEP);
  // Sections non vides, dans l'ordre et avec les titres du CV de l'étudiant.
  const sections = sectionsOrdonnees(cv)
    .map((x) => ({ ...x, vide: contenuSection(cv, s, x.cle, undefined) == null }))
    .filter((x) => !x.vide);
  return (
    <Document title={i.nom ? `CV ${i.nom}` : "CV"} author={i.nom || undefined} creator="Stages au Maroc">
      <Page size="A4" style={s.page}>
        <Text style={s.nom}>{i.nom || "Votre nom"}</Text>
        {i.titre ? <Text style={s.titre}>{i.titre}</Text> : null}
        {contact ? <Text style={s.contact}>{contact}</Text> : null}
        {sections.map((x, k) => {
          // Étiquette « Langues : » quand la section suivante y est rattachée,
          // et pour toute section rattachée elle-même.
          const rattachee = !x.titre && k > 0;
          const suivanteRattachee = !!sections[k + 1] && !sections[k + 1].titre;
          const libelle = LIBELLE[x.cle] ?? sectionLibre(cv, x.cle)?.titre ?? "";
          const etiquette = rattachee || suivanteRattachee ? libelle : undefined;
          return (
            <Section key={x.cle} s={s} titre={rattachee ? "" : x.titre || libelle}>
              {contenuSection(cv, s, x.cle, etiquette)}
            </Section>
          );
        })}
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
