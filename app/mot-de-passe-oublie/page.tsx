import { AuthFrame } from "@/components/auth-frame";
import { PRODUCT_VISUALS } from "@/lib/products";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Mot de passe oublié" };

export default function ForgotPage() {
  return (
    <AuthFrame
      image={PRODUCT_VISUALS.VIENNOISERIE.image}
      title={
        <>
          Mot de passe
          <br />
          <span className="font-extrabold">oublié&nbsp;?</span>
        </>
      }
      lead="Indiquez l’adresse e-mail de votre compte : nous vous envoyons un lien pour en choisir un nouveau."
    >
      <ForgotForm />
    </AuthFrame>
  );
}
