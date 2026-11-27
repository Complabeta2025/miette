import { execSync } from "node:child_process";

export default function globalSetup() {
  const env = { ...process.env };
  execSync("pnpm exec prisma migrate deploy", { env, stdio: "inherit" });
  execSync("pnpm exec tsx prisma/seed.ts", { env, stdio: "inherit" });
}
