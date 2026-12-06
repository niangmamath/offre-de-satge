import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { CV } from "./cv-types";

// Modèle PDF du CV (A4, une colonne, sobre : lisible par les logiciels de
// tri de CV des recruteurs). Polices standard Helvetica : accents français
// pris en charge, aucune police à télécharger au moment du rendu.

const INDIGO = "#3730a3";
const GRIS = "#4b5563";

const s = StyleSheet.create({
  page: { paddingVertical: 36, paddingHorizontal: 42, fontSize: 10, fontFamily: "Helvetica", color: "#111827", lineHeight: 1.35 },
  // lineHeight explicite : hérité de la page (1.35 pour 10 pt), il faisait
  // chevaucher le nom (20 pt) et le titre en dessous.
  nom: { fontSize: 20, lineHeight: 1.2, fontFamily: "Helvetica-Bold", color: INDIGO },
  titre: { fontSize: 12, lineHeight: 1.3, marginTop: 4, color: "#1f2937" },
  contact: { fontSize: 9, color: GRIS, marginTop: 4 },
  section: { marginTop: 14 },
  sectionTitre: {
    fontSize: 10.5,
    fontFamily: "Helvetica-Bold",
    color: INDIGO,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    borderBottomWidth: 1,
    borderBottomColor: "#c7d2fe",
    paddingBottom: 2,
    marginBottom: 6,
  },
  ligneTete: { flexDirection: "row", justifyContent: "space-between" },
  gras: { fontFamily: "Helvetica-Bold" },
  date: { fontSize: 9, color: GRIS },
  sous: { fontSize: 9.5, color: GRIS, marginBottom: 2 },
  puce: { flexDirection: "row", marginTop: 1.5 },
  puceSymbole: { width: 10 },
  puceTexte: { flex: 1 },
  bloc: { marginBottom: 7 },
});

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <View style={s.section} wrap>
      <Text style={s.sectionTitre}>{titre}</Text>
      {children}
    </View>
  );
}

const periode = (a: string, b: string) => (a && a === b ? a : [a, b].filter(Boolean).join(" – "));

function CvDocument({ cv }: { cv: CV }) {
  const i = cv.identite;
  const contact = [i.email, i.telephone, i.ville, ...i.liens].filter(Boolean).join("  ·  ");
  return (
    <Document title={i.nom ? `CV ${i.nom}` : "CV"} author={i.nom || undefined} creator="Stages au Maroc">
      <Page size="A4" style={s.page}>
        <Text style={s.nom}>{i.nom || "Votre nom"}</Text>
        {i.titre ? <Text style={s.titre}>{i.titre}</Text> : null}
        {contact ? <Text style={s.contact}>{contact}</Text> : null}

        {cv.profil ? (
          <Section titre="Profil">
            <Text>{cv.profil}</Text>
          </Section>
        ) : null}

        {cv.experiences.length ? (
          <Section titre="Expériences">
            {cv.experiences.map((e, k) => (
              <View key={k} style={s.bloc} wrap={false}>
                <View style={s.ligneTete}>
                  <Text style={s.gras}>{e.poste}</Text>
                  <Text style={s.date}>{periode(e.debut, e.fin)}</Text>
                </View>
                <Text style={s.sous}>{[e.entreprise, e.lieu].filter(Boolean).join(", ")}</Text>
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

        {cv.projets.length ? (
          <Section titre="Projets">
            {cv.projets.map((p, k) => (
              <View key={k} style={s.bloc} wrap={false}>
                <Text style={s.gras}>{p.titre}</Text>
                {p.description ? <Text>{p.description}</Text> : null}
                {p.technologies.length ? <Text style={s.sous}>{p.technologies.join(", ")}</Text> : null}
              </View>
            ))}
          </Section>
        ) : null}

        {cv.formations.length ? (
          <Section titre="Formation">
            {cv.formations.map((f, k) => (
              <View key={k} style={s.bloc} wrap={false}>
                <View style={s.ligneTete}>
                  <Text style={s.gras}>{f.diplome}</Text>
                  <Text style={s.date}>{periode(f.debut, f.fin)}</Text>
                </View>
                <Text style={s.sous}>{[f.etablissement, f.lieu].filter(Boolean).join(", ")}</Text>
                {f.details ? <Text>{f.details}</Text> : null}
              </View>
            ))}
          </Section>
        ) : null}

        {cv.competences.length ? (
          <Section titre="Compétences">
            <Text>{cv.competences.join("  ·  ")}</Text>
          </Section>
        ) : null}

        {cv.langues.length ? (
          <Section titre="Langues">
            <Text>{cv.langues.map((l) => (l.niveau ? `${l.langue} (${l.niveau})` : l.langue)).join("  ·  ")}</Text>
          </Section>
        ) : null}

        {cv.certifications.length ? (
          <Section titre="Certifications">
            <Text>{cv.certifications.join("  ·  ")}</Text>
          </Section>
        ) : null}

        {cv.centres_interet.length ? (
          <Section titre="Centres d'intérêt">
            <Text>{cv.centres_interet.join("  ·  ")}</Text>
          </Section>
        ) : null}
      </Page>
    </Document>
  );
}

export async function genererPdfCV(cv: CV): Promise<Buffer> {
  return renderToBuffer(<CvDocument cv={cv} />);
}
