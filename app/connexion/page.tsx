import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ROLE_HOME } from "@/lib/auth-rules";
import { LoginForm } from "./login-form";
import { ClearPageCache } from "@/components/pwa";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Connexion" };

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) redirect(ROLE_HOME[session.user.role]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center p-4">
      <ClearPageCache />
      <div className="mb-6 text-center">
        <p className="text-4xl" aria-hidden>🥖</p>
        <h1 className="text-3xl font-extrabold text-brand-700">Miette</h1>
        <p className="text-stone-700">Collecte mutualisée des invendus de boulangerie</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Connexion</CardTitle>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </main>
  );
}
