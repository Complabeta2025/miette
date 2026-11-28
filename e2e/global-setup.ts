import { execSync } from "node:child_process";
import { startMockResend } from "./mock-resend";

export default async function globalSetup() {
  const env = { ...process.env };
  execSync("pnpm exec prisma migrate deploy", { env, stdio: "inherit" });
  execSync("node --import tsx prisma/seed.ts", { env, stdio: "inherit" });
  // Faux Resend : les e-mails passent par le vrai adaptateur, sans rien envoyer
  return startMockResend();
}
