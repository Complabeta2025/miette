import { plateImgProps } from "@/lib/products";
import { LegalFooter } from "@/components/legal/legal-footer";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";

/** Cadre commun des pages publiques : une colonne sur téléphone, deux sur ordinateur */
export function AuthFrame({ title, lead, children, image }: { title: React.ReactNode; lead?: string; children: React.ReactNode; image?: string }) {
  return (
    <main className="mx-auto min-h-dvh max-w-md overflow-hidden px-6 pb-12 pt-6 lg:grid lg:max-w-none lg:grid-cols-2 lg:p-0">
      <div className="lg:flex lg:flex-col lg:justify-between lg:bg-stone-50 lg:px-16 lg:py-12 xl:px-24">
        <Link href="/connexion" aria-label="Retour à la connexion" className="self-start">
          <Logo />
        </Link>
        {image && (
          <div className="pointer-events-none relative mt-6 h-28 lg:mt-0 lg:h-[380px]" aria-hidden>
            <div className="absolute right-[-40px] top-0 h-32 w-32 drop-shadow-[0_20px_18px_rgba(60,38,15,0.2)] lg:right-0 lg:top-1/2 lg:h-[360px] lg:w-[360px] lg:-translate-y-1/2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...plateImgProps(image, "(max-width: 1024px) 128px, 360px")} alt="" fetchPriority="high" className="plate-spin h-full w-full object-contain" />
            </div>
          </div>
        )}
        <div>
          <h1 className="mt-8 text-[26px] font-light leading-[1.15] text-ink lg:mt-0 lg:text-5xl">{title}</h1>
          {lead && <p className="mb-7 mt-3 text-sm leading-relaxed text-soft lg:mb-0 lg:mt-5 lg:max-w-lg lg:text-base">{lead}</p>}
        </div>
      </div>
      <div className="lg:flex lg:flex-col lg:justify-center lg:overflow-y-auto lg:px-16 lg:py-12 xl:px-28">
        <div className="lg:mx-auto lg:w-full lg:max-w-md">
          {children}
          <p className="mt-10 text-center text-sm text-soft">
            <Link href="/connexion" className="font-medium text-ink underline underline-offset-4">
              Retour à la connexion
            </Link>
          </p>
          <LegalFooter className="-mx-6 mt-8 lg:mx-0 lg:px-0" />
        </div>
      </div>
    </main>
  );
}
