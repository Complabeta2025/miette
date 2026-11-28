import Link from "next/link";
import { Logo } from "@/components/brand/logo";

/** Cadre commun des pages publiques (inscription, mot de passe) */
export function AuthFrame({ title, lead, children, image }: { title: React.ReactNode; lead?: string; children: React.ReactNode; image?: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-12 pt-6">
      <Link href="/connexion" aria-label="Retour à la connexion" className="self-start">
        <Logo />
      </Link>
      {image && (
        <div className="pointer-events-none relative mt-6 h-28" aria-hidden>
          <div className="absolute right-[-40px] top-0 h-32 w-32 drop-shadow-[0_20px_18px_rgba(60,38,15,0.2)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" className="plate-spin h-full w-full object-contain" />
          </div>
        </div>
      )}
      <h1 className="mt-8 text-[26px] font-light leading-[1.15] text-ink">{title}</h1>
      {lead && <p className="mb-7 mt-3 text-sm leading-relaxed text-soft">{lead}</p>}
      {children}
      <p className="mt-10 text-center text-sm text-soft">
        <Link href="/connexion" className="font-medium text-ink underline underline-offset-4">
          Retour à la connexion
        </Link>
      </p>
    </main>
  );
}
