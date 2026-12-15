import Link from "next/link";
import { listerUtilisateurs, statsUtilisateurs } from "@/lib/admin-utilisateurs";
import { FORMULES } from "@/lib/premium-config";

export const dynamic = "force-dynamic";

const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR", { dateStyle: "medium", timeZone: "Africa/Casablanca" }) : "—";

export default async function AdminUtilisateursPage() {
  const [utilisateurs, s] = await Promise.all([listerUtilisateurs(), statsUtilisateurs()]);
  const pct = (n: number) => (s.comptes ? ` (${Math.round((n / s.comptes) * 100)} %)` : "");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold text-gray-900">Utilisateurs</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          ["Comptes", s.comptes, `${s.inscrits7j} ces 7 derniers jours`],
          ["Email vérifié", s.verifies, pct(s.verifies).trim()],
          ["Avec un CV de base", s.avecCvBase, pct(s.avecCvBase).trim()],
          ["Ont adapté un CV", s.ontAdapte, pct(s.ontAdapte).trim()],
          ["Actifs (7 jours)", s.actifs7j, "dernière connexion"],
          ["Adaptations", s.adaptations, `${s.adaptations7j} ces 7 derniers jours`],
          ["Lettres de motivation", s.lettres, ""],
        ].map(([l, v, sous]) => (
          <div key={l as string} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-gray-500">{l}</p>
            <p className="mt-1 text-xl font-bold text-gray-900">{v}</p>
            {sous ? <p className="text-xs text-gray-400">{sous}</p> : null}
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-3 py-2">Compte</th>
              <th className="px-3 py-2">Inscrit</th>
              <th className="px-3 py-2">Dernière connexion</th>
              <th className="px-3 py-2">Offre</th>
              <th className="px-3 py-2 text-right">CV de base</th>
              <th className="px-3 py-2 text-right">Adaptations</th>
              <th className="px-3 py-2 text-right">Lettres</th>
              <th className="px-3 py-2">Dernière adaptation</th>
              <th className="px-3 py-2 text-right">Payé</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {utilisateurs.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-3 py-2">
                  <Link prefetch={false} href={`/admin/utilisateurs/${u.id}`} className="font-medium text-indigo-700 hover:underline">
                    {u.email}
                  </Link>
                  <p className="text-xs text-gray-500">
                    {u.nom || "—"}
                    {!u.email_verifie ? <span className="ml-1 rounded bg-amber-50 px-1.5 text-amber-700">non vérifié</span> : null}
                    {u.relances_ok !== false ? (
                      <Link prefetch={false} href={`/admin/utilisateurs/${u.id}#ecrire`} className="ml-2 font-medium text-indigo-600 hover:underline">
                        ✉ Écrire
                      </Link>
                    ) : null}
                  </p>
                </td>
                <td className="px-3 py-2 text-gray-600">{date(u.cree_le)}</td>
                <td className="px-3 py-2 text-gray-600">{date(u.derniere_connexion)}</td>
                <td className="px-3 py-2">
                  {u.formule ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                      {FORMULES[u.formule].nom}
                      {u.pack_restantes !== null ? ` · ${u.pack_restantes} rest.` : ""}
                    </span>
                  ) : (
                    <span className="text-xs text-gray-500">Gratuit</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  {u.cv_base}
                  {u.cv_base_erreurs ? <span className="block text-xs text-red-600">{u.cv_base_erreurs} import(s) échoué(s)</span> : null}
                </td>
                <td className="px-3 py-2 text-right">
                  <span className="font-semibold">{u.adaptations}</span>
                  <span className="text-xs text-gray-500"> ({u.adaptations_semaine} sem.)</span>
                  {u.erreurs ? <span className="block text-xs text-red-600">{u.erreurs} en erreur</span> : null}
                </td>
                <td className="px-3 py-2 text-right">{u.lettres}</td>
                <td className="px-3 py-2 text-gray-600">{date(u.derniere_adaptation)}</td>
                <td className="px-3 py-2 text-right">{u.paye ? `${u.paye} MAD` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
