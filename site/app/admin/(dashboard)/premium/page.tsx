import { listerPremiumActifs, rechercherEtudiants, statsPremium, type EtudiantAdmin } from "@/lib/premium";
import AdminPremiumActions from "@/components/AdminPremiumActions";
import { FORMULES } from "@/lib/premium-config";

export const dynamic = "force-dynamic";

const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "Africa/Casablanca" });

function Ligne({ e }: { e: EtudiantAdmin }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="text-sm">
        <p className="font-semibold text-gray-900">
          {e.email}
          {e.nom ? <span className="font-normal text-gray-500"> · {e.nom}</span> : null}
        </p>
        <p className="text-xs text-gray-500">
          Inscrit le {date(e.cree_le)} · {e.adaptations_semaine} adaptation(s) cette semaine, {e.adaptations_total} au total
          {e.formule ? (
            <span
              className={`ml-1 rounded-full px-2 py-0.5 font-medium ${e.formule === "illimite" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}
            >
              {FORMULES[e.formule].nom} jusqu&apos;au {date(e.premium_jusqua as string)}
              {e.pack_restantes !== null ? ` · ${e.pack_restantes} adaptation(s) restante(s)` : ""}
            </span>
          ) : null}
        </p>
      </div>
      <AdminPremiumActions etudiantId={e.id} email={e.email} formule={e.formule} />
    </li>
  );
}

export default async function AdminPremiumPage(props: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await props.searchParams;
  const [resultats, actifs, stats] = await Promise.all([rechercherEtudiants(q), listerPremiumActifs(), statsPremium()]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold text-gray-900">Abonnements Premium</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Étudiants inscrits", stats.inscrits],
          [`${FORMULES.essentiel.nom} actifs`, stats.essentiel],
          [`${FORMULES.illimite.nom} actifs`, stats.illimite],
          ["Encaissé ce mois", `${stats.encaisseMois} MAD`],
          ["Encaissé au total", `${stats.encaisseTotal} MAD`],
        ].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">{l}</p>
            <p className="mt-1 text-xl font-bold text-gray-900">{v}</p>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Donner l&apos;accès</h2>
        <p className="text-sm text-gray-600">
          Après le paiement reçu sur WhatsApp, cherchez l&apos;étudiant par l&apos;email indiqué dans son message puis cliquez
          sur la formule payée ({FORMULES.essentiel.nom} {FORMULES.essentiel.prix} MAD ou {FORMULES.illimite.nom}{" "}
          {FORMULES.illimite.prix} MAD) : il reçoit un email de confirmation, et un rappel avant la fin.
        </p>
        <form className="flex gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="Email de l'étudiant…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            Rechercher
          </button>
        </form>
        {resultats.length === 0 ? (
          <p className="text-sm text-gray-500">Aucun compte vérifié ne correspond.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {resultats.map((e) => (
              <Ligne key={e.id} e={e} />
            ))}
          </ul>
        )}
        {!q ? <p className="text-xs text-gray-400">Sans recherche : les 30 derniers inscrits.</p> : null}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Premium actifs ({actifs.length}) — fin la plus proche en premier
        </h2>
        {actifs.length === 0 ? (
          <p className="text-sm text-gray-500">Aucun abonnement actif pour l&apos;instant.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {actifs.map((e) => (
              <Ligne key={e.id} e={e} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
