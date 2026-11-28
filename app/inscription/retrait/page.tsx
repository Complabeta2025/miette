import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { basketsEnabled } from "@/lib/features";
import { PRODUCT_VISUALS } from "@/lib/products";
import { PickerSignupForm } from "./picker-signup-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Créer un compte pour réserver" };

export default function PickerSignupPage() {
  if (!basketsEnabled()) notFound();
  return (
    <AuthFrame
      image={PRODUCT_VISUALS.PAIN.image}
      title={
        <>
          Réservez les invendus
          <br />
          <span className="font-extrabold">de votre quartier.</span>
        </>
      }
      lead="Un compte suffit : réservez un ou plusieurs paniers et récupérez-les directement à la boulangerie, à pied, à vélo ou en livraison."
    >
      <PickerSignupForm />
    </AuthFrame>
  );
}
