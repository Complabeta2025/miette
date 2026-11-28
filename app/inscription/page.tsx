import { redirect } from "next/navigation";
import { basketsEnabled } from "@/lib/features";
import { auth } from "@/auth";
import { ROLE_HOME } from "@/lib/auth-rules";
import { sessionIsAlive } from "@/lib/session";
import { AuthFrame } from "@/components/auth-frame";
import { PRODUCT_VISUALS } from "@/lib/products";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Créer un compte" };

export default async function SignupPage() {
  const session = await auth();
  if (session?.user && (await sessionIsAlive(session.user.id))) redirect(ROLE_HOME[session.user.role]);
  return (
    <AuthFrame
      image={PRODUCT_VISUALS.PATISSERIE.image}
      title={
        <>
          {basketsEnabled() ? "Publiez vos paniers," : "Rejoignez la tournée,"}
          <br />
          <span className="font-extrabold">vos invendus comptent.</span>
        </>
      }
      lead={basketsEnabled() ? "Créez votre compte boulangerie pour publier vos invendus. Votre compte sera activé après vérification de votre adresse." : "Inscription gratuite pour les boulangeries. Nous vérifions votre adresse et votre créneau de passage, puis nous activons votre compte."}
    >
      <SignupForm />
    </AuthFrame>
  );
}
