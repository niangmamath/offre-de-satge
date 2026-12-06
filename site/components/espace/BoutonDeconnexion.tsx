"use client";

import { useRouter } from "next/navigation";
import { envoyer } from "./ui";

export default function BoutonDeconnexion() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await envoyer("/api/compte/deconnexion", {});
        router.push("/");
        router.refresh();
      }}
      className="text-sm text-indigo-100 hover:text-white"
    >
      Déconnexion
    </button>
  );
}
