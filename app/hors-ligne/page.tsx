export const metadata = { title: "Hors ligne" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center p-6 text-center">
      <h1 className="text-2xl font-extrabold text-brand-700">Pas de connexion</h1>
      <p className="mt-2 text-stone-800">
        Cette page n&apos;est pas disponible hors ligne. Les arrêts de la tournée déjà ouverts restent consultables,
        et les enlèvements saisis seront envoyés dès le retour du réseau.
      </p>
      <a href="/collecteur" className="mt-6 inline-flex h-14 items-center justify-center rounded-xl bg-brand-600 px-6 text-lg font-semibold text-white">
        Revenir à la tournée
      </a>
    </main>
  );
}
