"use client";

import { useEffect, useState } from "react";

/** Bouton d'envoi arrondi avec flèche (pages publiques).
 *  Inactif tant que la page n'est pas prête, pour que le résultat s'affiche toujours. */
export function SubmitPill({ pending, label, pendingLabel }: { pending: boolean; label: string; pendingLabel: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <button
      type="submit"
      disabled={pending || !ready}
      className="group flex h-14 w-full items-center justify-between rounded-full bg-ink pl-6 pr-2 text-[15px] font-semibold text-white transition-transform duration-300 active:scale-[0.98] disabled:opacity-50"
    >
      {pending ? pendingLabel : label}
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink transition-transform duration-500 ease-[var(--ease-soft)] group-hover:translate-x-0.5" aria-hidden>
        →
      </span>
    </button>
  );
}
