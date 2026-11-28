"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export async function loginAction(_prev: string | null, formData: FormData): Promise<string | null> {
  try {
    await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirectTo: "/",
    });
    return null;
  } catch (e) {
    if (e instanceof AuthError) {
      if ((e as { code?: string }).code === "trop_de_tentatives") return "Trop de tentatives. Patientez quelques minutes avant de réessayer, ou utilisez « Mot de passe oublié ».";
      return "Email ou mot de passe incorrect.";
    }
    throw e; // redirection Next.js
  }
}
