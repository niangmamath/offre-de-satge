import Link from "next/link";
import { notFound } from "next/navigation";
import { ficheUtilisateur, resumerCV, type DocumentAdmin } from "@/lib/admin-utilisateurs";
import { FORMULES } from "@/lib/premium-config";
import AdminMailEtudiant from "@/components/AdminMailEtudiant";
import AdminValiderEmail from "@/components/AdminValiderEmail";

export const dynamic = "force-dynamic";

const date = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" })
    : "—";

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">{titre}</h2>
      {children}
    </section>
  );
}

function Info({ l, v }: { l: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{l}</dt>
      <dd className="text-sm text-gray-900">{v}</dd>
    </div>
  );
}

const lienPdf = (d: DocumentAdmin) =>
  d.statut === "termine" && d.cv ? (
    <a href={`/api/admin/cv/${d.id}/pdf`} className="text-xs font-medium text-indigo-600 hover:underline">
      PDF
    </a>
  ) : null;

export default async function FicheUtilisateurPage(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const f = await ficheUtilisateur(id);
  if (!f) notFound();
  const { u, documents, paiements, commandes, relances } = f;
  const bases = documents.filter((d) => d.type === "base");
  const adaptes = documents.filter((d) => d.type === "adapte");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link prefetch={false} href="/admin/utilisateurs" className="text-sm text-indigo-600 hover:underline">
          ← Utilisateurs
        </Link>
        <h1 className="mt-1 text-xl font-bold text-gray-900">{u.email}</h1>
        <p className="text-sm text-gray-500">{u.nom || "Nom non renseigné"}</p>
      </div>

      <Bloc titre="Compte">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Info l="Inscrit le" v={date(u.cree_le)} />
          <Info l="Dernière connexion" v={date(u.derniere_connexion)} />
          <Info
            l="Email vérifié"
            v={
              u.email_verifie ? (
                "Oui"
              ) : (
                <span className="flex flex-wrap items-center gap-2">
                  Non <AdminValiderEmail etudiantId={u.id} email={u.email} />
                </span>
              )
            }
          />
          <Info l="Consentement" v={date(u.consentement_le)} />
          <Info
            l="Offre"
            v={
              u.formule
                ? `${FORMULES[u.formule].nom} jusqu'au ${date(u.premium_jusqua)}${u.pack_restantes !== null ? ` · ${u.pack_restantes} restantes` : ""}`
                : "Gratuit"
            }
          />
          <Info l="Adaptations" v={`${u.adaptations} au total · ${u.adaptations_semaine} cette semaine${u.erreurs ? ` · ${u.erreurs} en erreur` : ""}`} />
          <Info l="Lettres de motivation" v={u.lettres} />
          <Info l="Payé" v={u.paye ? `${u.paye} MAD` : "—"} />
          <Info l="Domaines recherchés" v={u.pref_domaines?.length ? u.pref_domaines.join(", ") : "—"} />
          <Info l="Ville recherchée" v={u.pref_ville || "—"} />
          <Info l="Relances email" v={u.relances_ok === false ? "Désinscrit" : "Acceptées"} />
          <Info l="Relances reçues" v={u.relances} />
        </dl>
      </Bloc>

      <div id="ecrire" className="scroll-mt-4">
        <Bloc titre="Écrire à cet étudiant">
          <AdminMailEtudiant etudiantId={u.id} email={u.email} desinscrit={u.relances_ok === false} />
        </Bloc>
      </div>

      <Bloc titre={`CV de base (${bases.length})`}>
        {bases.length === 0 ? (
          <p className="text-sm text-gray-500">Aucun CV importé.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {bases.map((d) => {
              const r = d.cv ? resumerCV(d.cv) : null;
              return (
                <li key={d.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-gray-900">
                      {d.titre || "CV"}{" "}
                      <span className="font-normal text-gray-500">
                        · importé le {date(d.cree_le)} {d.source ? `depuis un ${d.source === "pdf" ? "PDF" : "texte collé"}` : ""} · {d.statut}
                      </span>
                    </p>
                    {lienPdf(d)}
                  </div>
                  {d.erreur ? <p className="mt-1 text-xs text-red-600">{d.erreur}</p> : null}
                  {d.cv && r ? (
                    <div className="mt-2 grid gap-1 text-gray-700">
                      <p>
                        <span className="text-gray-500">Titre : </span>
                        {d.cv.identite.titre || "—"} · <span className="text-gray-500">Ville : </span>
                        {d.cv.identite.ville || "—"}
                      </p>
                      <p>
                        <span className="text-gray-500">Sections : </span>
                        {r.sections.join(" → ") || "—"}
                      </p>
                      <p>
                        <span className="text-gray-500">Expériences : </span>
                        {r.experiences} · <span className="text-gray-500">Projets : </span>
                        {r.projets}
                        {r.autres.length ? (
                          <>
                            {" "}
                            · <span className="text-gray-500">Autres sections : </span>
                            {r.autres.join(", ")}
                          </>
                        ) : null}
                      </p>
                      <p>
                        <span className="text-gray-500">Formation : </span>
                        {r.formations.join(" ; ") || "—"}
                      </p>
                      <p>
                        <span className="text-gray-500">Compétences : </span>
                        {r.competences.join(", ") || "—"}
                      </p>
                      <p>
                        <span className="text-gray-500">Langues : </span>
                        {r.langues.join(", ") || "—"}
                      </p>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Bloc>

      <Bloc titre={`CV adaptés (${adaptes.length})`}>
        {adaptes.length === 0 ? (
          <p className="text-sm text-gray-500">Aucune adaptation.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {adaptes.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium text-gray-900">
                    {d.offre_titre || d.titre}
                    {d.offre_entreprise ? <span className="font-normal text-gray-500"> · {d.offre_entreprise}</span> : null}
                  </p>
                  <p className="text-xs text-gray-500">
                    {date(d.cree_le)} · {d.statut}
                    {d.score !== null ? ` · adéquation ${d.score} %` : ""}
                    {d.lettre ? " · lettre générée" : ""}
                  </p>
                  {d.erreur ? <p className="text-xs text-red-600">{d.erreur}</p> : null}
                </div>
                {lienPdf(d)}
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      <div className="grid gap-5 md:grid-cols-3">
        <Bloc titre={`Paiements (${paiements.length})`}>
          {paiements.length === 0 ? (
            <p className="text-sm text-gray-500">Aucun.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {paiements.map((p, k) => (
                <li key={k}>
                  {p.montant} MAD · {p.reference || "—"} · {p.statut}
                  <span className="block text-xs text-gray-500">{date(p.cree_le)}{p.note ? ` · ${p.note}` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Bloc>
        <Bloc titre={`Commandes « On postule pour vous » (${commandes.length})`}>
          {commandes.length === 0 ? (
            <p className="text-sm text-gray-500">Aucune.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {commandes.map((c, k) => (
                <li key={k}>
                  {c.quantite} candidatures · {c.montant} MAD · {c.statut}
                  <span className="block text-xs text-gray-500">{date(c.cree_le)}</span>
                </li>
              ))}
            </ul>
          )}
        </Bloc>
        <Bloc titre={`Relances envoyées (${relances.length})`}>
          {relances.length === 0 ? (
            <p className="text-sm text-gray-500">Aucune.</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {relances.map((r, k) => (
                <li key={k}>
                  {r.cle} {r.commerciale ? "· commerciale" : ""}
                  <span className="block text-xs text-gray-500">{date(r.envoyee_le)}</span>
                </li>
              ))}
            </ul>
          )}
        </Bloc>
      </div>
    </div>
  );
}
