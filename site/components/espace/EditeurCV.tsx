"use client";

import { useEffect, useState } from "react";
import type { CleSection, CV, ElementLibre, Experience, Formation, GroupeCompetences, Langue, Projet, SectionLibre } from "@/lib/cv-types";
import { champ } from "./ui";

// Éditeur du CV structuré : chaque section est modifiable, les listes
// (expériences, formations…) s'ajoutent, se suppriment et se réordonnent.
// Composant contrôlé : l'état vit dans le parent (VueDocument).

const lignes = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const virgules = (s: string) => s.split(/[,\n]/).map((l) => l.trim()).filter(Boolean);

function Champ({
  label,
  value,
  onChange,
  long = false,
  rows = 3,
  aide,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  long?: boolean;
  rows?: number;
  aide?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-gray-700">
      {label}
      {long ? (
        <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className={`${champ} resize-y`} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} className={champ} />
      )}
      {aide ? <span className="text-xs text-gray-500">{aide}</span> : null}
    </label>
  );
}

/** Champ dont la valeur est une liste (une par ligne, ou séparées par des
 * virgules). Garde le texte brut pendant la saisie : sinon taper « Entrée »
 * ou « , » serait aussitôt effacé par l'analyse. */
function ChampListe({
  label,
  valeur,
  onChange,
  separateur,
  long = false,
  rows = 3,
  aide,
}: {
  label: string;
  valeur: string[];
  onChange: (v: string[]) => void;
  separateur: "ligne" | "virgule";
  long?: boolean;
  rows?: number;
  aide?: string;
}) {
  const joindre = (v: string[]) => v.join(separateur === "ligne" ? "\n" : ", ");
  const analyser = separateur === "ligne" ? lignes : virgules;
  const [brut, setBrut] = useState(() => joindre(valeur));
  // Valeur changée depuis l'extérieur (ex. « revenir à la version IA ») : resynchroniser.
  useEffect(() => {
    if (joindre(analyser(brut)) !== joindre(valeur)) setBrut(joindre(valeur));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeur]);
  return (
    <Champ
      label={label}
      value={brut}
      onChange={(v) => {
        setBrut(v);
        onChange(analyser(v));
      }}
      long={long}
      rows={rows}
      aide={aide}
    />
  );
}

function Section({ titre, children, action }: { titre: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-indigo-800">{titre}</h3>
        {action}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

const btnLien = "text-xs font-medium text-indigo-600 hover:text-indigo-800 disabled:opacity-40";

/** Liste d'objets avec ajout / suppression / déplacement. */
function ListeObjets<T>({
  items,
  onChange,
  vide,
  rendu,
  libelleAjout,
}: {
  items: T[];
  onChange: (v: T[]) => void;
  vide: T;
  rendu: (item: T, maj: (patch: Partial<T>) => void) => React.ReactNode;
  libelleAjout: string;
}) {
  const deplacer = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const copie = [...items];
    [copie[i], copie[j]] = [copie[j], copie[i]];
    onChange(copie);
  };
  return (
    <>
      {items.map((item, i) => (
        <div key={i} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
          <div className="mb-2 flex justify-end gap-3">
            <button type="button" className={btnLien} disabled={i === 0} onClick={() => deplacer(i, -1)}>
              Monter
            </button>
            <button type="button" className={btnLien} disabled={i === items.length - 1} onClick={() => deplacer(i, 1)}>
              Descendre
            </button>
            <button
              type="button"
              className="text-xs font-medium text-red-600 hover:text-red-800"
              onClick={() => onChange(items.filter((_, k) => k !== i))}
            >
              Supprimer
            </button>
          </div>
          <div className="flex flex-col gap-3">
            {rendu(item, (patch) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x))))}
          </div>
        </div>
      ))}
      <button type="button" className={`${btnLien} self-start`} onClick={() => onChange([...items, { ...vide }])}>
        + {libelleAjout}
      </button>
    </>
  );
}

const grille = "grid grid-cols-1 gap-3 sm:grid-cols-2";

export default function EditeurCV({ cv, onChange }: { cv: CV; onChange: (cv: CV) => void }) {
  const maj = (patch: Partial<CV>) => onChange({ ...cv, ...patch });
  const id = cv.identite;
  const majId = (patch: Partial<CV["identite"]>) => maj({ identite: { ...id, ...patch } });
  // Titres des sections du CV d'origine (ex. « Expériences & Projets »).
  const titre = (cle: CleSection, defaut: string) => cv.sections.find((x) => x.cle === cle)?.titre || defaut;

  return (
    <div className="flex flex-col gap-4">
      <Section titre="En-tête">
        <div className={grille}>
          <Champ label="Nom" value={id.nom} onChange={(v) => majId({ nom: v })} />
          <Champ label="Titre" value={id.titre} onChange={(v) => majId({ titre: v })} />
          <Champ label="Email" value={id.email} onChange={(v) => majId({ email: v })} />
          <Champ label="Téléphone" value={id.telephone} onChange={(v) => majId({ telephone: v })} />
          <Champ label="Ville" value={id.ville} onChange={(v) => majId({ ville: v })} />
          <ChampListe
            label="Liens (LinkedIn, GitHub…)"
            valeur={id.liens}
            separateur="virgule"
            onChange={(v) => majId({ liens: v })}
            aide="Séparés par des virgules"
          />
        </div>
      </Section>

      <Section titre="Profil">
        <Champ label="Accroche" value={cv.profil} onChange={(v) => maj({ profil: v })} long rows={4} />
      </Section>

      <Section titre={titre("experiences", "Expériences")}>
        <ListeObjets<Experience>
          items={cv.experiences}
          onChange={(v) => maj({ experiences: v })}
          vide={{ poste: "", entreprise: "", lieu: "", debut: "", fin: "", points: [] }}
          libelleAjout="Ajouter une expérience"
          rendu={(e, m) => (
            <>
              <div className={grille}>
                <Champ label="Poste" value={e.poste} onChange={(v) => m({ poste: v })} />
                <Champ label="Entreprise" value={e.entreprise} onChange={(v) => m({ entreprise: v })} />
                <Champ label="Début" value={e.debut} onChange={(v) => m({ debut: v })} />
                <Champ label="Fin" value={e.fin} onChange={(v) => m({ fin: v })} />
                <Champ label="Lieu" value={e.lieu} onChange={(v) => m({ lieu: v })} />
              </div>
              <ChampListe
                label="Missions et réalisations"
                valeur={e.points}
                separateur="ligne"
                onChange={(v) => m({ points: v })}
                long
                rows={4}
                aide="Une ligne par point"
              />
            </>
          )}
        />
      </Section>

      <Section titre={titre("projets", "Projets")}>
        <ListeObjets<Projet>
          items={cv.projets}
          onChange={(v) => maj({ projets: v })}
          vide={{ titre: "", description: "", technologies: [] }}
          libelleAjout="Ajouter un projet"
          rendu={(p, m) => (
            <>
              <Champ label="Titre" value={p.titre} onChange={(v) => m({ titre: v })} />
              <Champ label="Description" value={p.description} onChange={(v) => m({ description: v })} long />
              <ChampListe
                label="Technologies"
                valeur={p.technologies}
                separateur="virgule"
                onChange={(v) => m({ technologies: v })}
                aide="Séparées par des virgules"
              />
            </>
          )}
        />
      </Section>

      <Section titre={titre("formations", "Formation")}>
        <ListeObjets<Formation>
          items={cv.formations}
          onChange={(v) => maj({ formations: v })}
          vide={{ diplome: "", etablissement: "", lieu: "", debut: "", fin: "", details: "" }}
          libelleAjout="Ajouter une formation"
          rendu={(f, m) => (
            <>
              <div className={grille}>
                <Champ label="Diplôme" value={f.diplome} onChange={(v) => m({ diplome: v })} />
                <Champ label="Établissement" value={f.etablissement} onChange={(v) => m({ etablissement: v })} />
                <Champ label="Début" value={f.debut} onChange={(v) => m({ debut: v })} />
                <Champ label="Fin" value={f.fin} onChange={(v) => m({ fin: v })} />
                <Champ label="Lieu" value={f.lieu} onChange={(v) => m({ lieu: v })} />
              </div>
              <Champ label="Détails" value={f.details} onChange={(v) => m({ details: v })} long rows={2} />
            </>
          )}
        />
      </Section>

      <Section titre="Compétences, langues et autres">
        {cv.groupes_competences.length ? (
          // CV d'origine rangé par catégories : on édite les catégories, la
          // liste à plat en est déduite.
          <ListeObjets<GroupeCompetences>
            items={cv.groupes_competences}
            onChange={(v) => maj({ groupes_competences: v, competences: [...new Set(v.flatMap((g) => g.items))] })}
            vide={{ nom: "", items: [] }}
            libelleAjout="Ajouter une catégorie de compétences"
            rendu={(g, m) => (
              <div className={grille}>
                <Champ label="Catégorie" value={g.nom} onChange={(v) => m({ nom: v })} />
                <ChampListe
                  label="Compétences"
                  valeur={g.items}
                  separateur="virgule"
                  onChange={(v) => m({ items: v })}
                  aide="Séparées par des virgules"
                />
              </div>
            )}
          />
        ) : (
          <ChampListe
            label="Compétences"
            valeur={cv.competences}
            separateur="virgule"
            onChange={(v) => maj({ competences: v })}
            long
            rows={3}
            aide="Séparées par des virgules, les plus importantes d'abord"
          />
        )}
        <ListeObjets<Langue>
          items={cv.langues}
          onChange={(v) => maj({ langues: v })}
          vide={{ langue: "", niveau: "" }}
          libelleAjout="Ajouter une langue"
          rendu={(l, m) => (
            <div className={grille}>
              <Champ label="Langue" value={l.langue} onChange={(v) => m({ langue: v })} />
              <Champ label="Niveau" value={l.niveau} onChange={(v) => m({ niveau: v })} />
            </div>
          )}
        />
        <ChampListe
          label="Certifications"
          valeur={cv.certifications}
          separateur="ligne"
          onChange={(v) => maj({ certifications: v })}
          long
          rows={2}
          aide="Une par ligne"
        />
        <ChampListe
          label="Centres d'intérêt"
          valeur={cv.centres_interet}
          separateur="virgule"
          onChange={(v) => maj({ centres_interet: v })}
          aide="Séparés par des virgules"
        />
      </Section>

      <Section titre="Autres sections de votre CV">
        <p className="text-xs text-gray-500">
          Sections propres à votre CV (vie associative, prix, bénévolat…), conservées telles quelles et placées comme dans votre CV d&apos;origine.
        </p>
        <ListeObjets<SectionLibre>
          items={cv.autres_sections}
          onChange={(v) => maj({ autres_sections: v })}
          vide={{ id: `n${Date.now().toString(36)}`, titre: "", elements: [] }}
          libelleAjout="Ajouter une section"
          rendu={(sec, m) => (
            <>
              <Champ label="Titre de la section" value={sec.titre} onChange={(v) => m({ titre: v })} />
              <ListeObjets<ElementLibre>
                items={sec.elements}
                onChange={(v) => m({ elements: v })}
                vide={{ titre: "", sous_titre: "", date: "", points: [] }}
                libelleAjout="Ajouter un élément"
                rendu={(el, me) => (
                  <>
                    <div className={grille}>
                      <Champ label="Titre" value={el.titre} onChange={(v) => me({ titre: v })} />
                      <Champ label="Date" value={el.date} onChange={(v) => me({ date: v })} />
                      <Champ label="Organisation ou lieu" value={el.sous_titre} onChange={(v) => me({ sous_titre: v })} />
                    </div>
                    <ChampListe
                      label="Description"
                      valeur={el.points}
                      separateur="ligne"
                      onChange={(v) => me({ points: v })}
                      long
                      rows={2}
                      aide="Une ligne par point (facultatif)"
                    />
                  </>
                )}
              />
            </>
          )}
        />
      </Section>
    </div>
  );
}
