import { listerPremiumActifs, rechercherEtudiants, statsPremium, type EtudiantAdmin } from "@/lib/premium";
import AdminPremiumActions from "@/components/AdminPremiumActions";

export const dynamic = "force-dynamic";

const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "Africa/Casablanca" });

function Ligne({ e }: { e: EtudiantAdmin }) {
  const actif = !!e.premium_jusqua && new Date(e.premium_jusqua) > new Date();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <div className="text-sm">
        <p className="font-semibold text-gray-900">
          {e.email}
          {e.nom ? <span className="font-normal text-gray-500"> · {e.nom}</span> : null}
        </p>
        <p className="text-xs text-gray-500">
          Inscrit le {date(e.cree_le)} · {e.adaptations_mois} adaptation(s) ce mois, {e.adaptations_total} au total
          {actif ? (
            <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
              Premium jusqu&apos;au {date(e.premium_jusqua as string)}
            </span>
          ) : null}
        </p>
      </div>
      <AdminPremiumActions etudiantId={e.id} email={e.email} actif={actif} />
    </li>
  );
}

export default async function AdminPremiumPage(props: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await props.searchParams;
  const [resultats, actifs, stats] = await Promise.all([rechercherEtudiants(q), listerPremiumActifs(), statsPremium()]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold text-gray-900">Pack Premium</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Étudiants inscrits", stats.inscrits],
          ["Premium actifs", stats.actifs],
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
          sur « Activer 30 jours » : il reçoit un email de confirmation, et un rappel avant la fin.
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
          <p className="text-sm text-gray-500">Aucun Pack actif pour l&apos;instant.</p>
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
