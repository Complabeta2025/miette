import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { Alert } from "@/components/ui/alert";
import { resetTokenIsValid } from "@/lib/services/accounts";
import { PRODUCT_VISUALS } from "@/lib/products";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Nouveau mot de passe" };
export const dynamic = "force-dynamic";

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = token.length >= 20 && (await resetTokenIsValid(token));
  return (
    <AuthFrame
      image={PRODUCT_VISUALS.PAIN.image}
      title={
        <>
          Choisissez un
          <br />
          <span className="font-extrabold">nouveau mot de passe</span>
        </>
      }
    >
      {valid ? (
        <div className="mt-7">
          <ResetForm token={token} />
        </div>
      ) : (
        <div className="mt-7 space-y-4">
          <Alert variant="warning">Ce lien n’est plus valable (il a déjà servi ou il a expiré).</Alert>
          <Link href="/mot-de-passe-oublie" className="flex h-14 items-center justify-center rounded-full bg-ink text-[15px] font-semibold text-white">
            Faire une nouvelle demande
          </Link>
        </div>
      )}
    </AuthFrame>
  );
}
