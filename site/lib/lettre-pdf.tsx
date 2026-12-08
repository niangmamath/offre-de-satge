import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { CV } from "./cv-types";
import type { Lettre } from "./lettre-types";

// Lettre de motivation au format A4, même style sobre que le CV.

const s = StyleSheet.create({
  page: { paddingVertical: 48, paddingHorizontal: 56, fontSize: 10.5, fontFamily: "Helvetica", color: "#111827", lineHeight: 1.45 },
  nom: { fontSize: 13, lineHeight: 1.3, fontFamily: "Helvetica-Bold", color: "#3730a3" },
  contact: { fontSize: 9.5, color: "#4b5563", marginTop: 2 },
  destinataire: { marginTop: 22, alignSelf: "flex-end", textAlign: "right" },
  date: { marginTop: 14, alignSelf: "flex-end", color: "#4b5563" },
  objet: { marginTop: 22, fontFamily: "Helvetica-Bold" },
  salutation: { marginTop: 16 },
  paragraphe: { marginTop: 10, textAlign: "justify" },
  formule: { marginTop: 14 },
  signature: { marginTop: 22, fontFamily: "Helvetica-Bold" },
});

function LettreDocument({ lettre, cv, entreprise }: { lettre: Lettre; cv: CV; entreprise: string }) {
  const i = cv.identite;
  const contact = [i.email, i.telephone, i.ville].filter(Boolean).join("  ·  ");
  const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Casablanca" });
  return (
    <Document title={`Lettre de motivation${i.nom ? ` ${i.nom}` : ""}`} author={i.nom || undefined} creator="Stages au Maroc">
      <Page size="A4" style={s.page}>
        <View>
          <Text style={s.nom}>{i.nom || "Votre nom"}</Text>
          {contact ? <Text style={s.contact}>{contact}</Text> : null}
        </View>
        {entreprise ? <Text style={s.destinataire}>{entreprise}</Text> : null}
        <Text style={s.date}>{i.ville ? `${i.ville}, le ${date}` : `Le ${date}`}</Text>
        {lettre.objet ? <Text style={s.objet}>Objet : {lettre.objet}</Text> : null}
        <Text style={s.salutation}>{lettre.salutation}</Text>
        {lettre.paragraphes.map((p, k) => (
          <Text key={k} style={s.paragraphe}>
            {p}
          </Text>
        ))}
        {lettre.formule ? <Text style={s.formule}>{lettre.formule}</Text> : null}
        <Text style={s.signature}>{i.nom}</Text>
      </Page>
    </Document>
  );
}

export async function genererPdfLettre(lettre: Lettre, cv: CV, entreprise: string): Promise<Buffer> {
  return renderToBuffer(<LettreDocument lettre={lettre} cv={cv} entreprise={entreprise} />);
}
