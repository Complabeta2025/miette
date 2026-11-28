import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { ActionForm } from "@/components/admin/action-form";
import { Input, Label } from "@/components/ui/input";
import { basketsEnabled } from "@/lib/features";
import { PRODUCT_VISUALS } from "@/lib/products";
import { signupPickerAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Créer un compte pour réserver" };

export default function PickerSignupPage() {
  if (!basketsEnabled()) notFound();
  return (
    <AuthFrame image={PRODUCT_VISUALS.PAIN.image} title="Réservez les invendus du quartier" lead="Créez un compte pour réserver un panier et le récupérer directement à la boulangerie.">
      <ActionForm action={signupPickerAction} submitLabel="Créer mon compte">
        <div className="space-y-4">
          <div><Label htmlFor="name">Votre nom</Label><Input id="name" name="name" autoComplete="name" minLength={2} maxLength={100} required /></div>
          <div><Label htmlFor="email">E-mail</Label><Input id="email" name="email" type="email" autoComplete="email" required /></div>
          <div><Label htmlFor="password">Mot de passe (12 caractères minimum)</Label><Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required /></div>
          <label className="flex items-start gap-3 text-sm text-soft">
            <input type="checkbox" name="terms" className="mt-1" required />
            <span>J’accepte les <Link href="/cgu" className="underline">conditions d’utilisation</Link>. Voir la <Link href="/confidentialite" className="underline">politique de confidentialité</Link>.</span>
          </label>
        </div>
      </ActionForm>
      <Link href="/connexion" className="mt-5 inline-block font-semibold underline">Me connecter</Link>
    </AuthFrame>
  );
}
