"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="h-10 rounded-full border border-stone-300 px-4 text-sm font-semibold print:hidden">
      Imprimer
    </button>
  );
}
