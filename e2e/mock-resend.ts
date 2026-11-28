import http from "node:http";

/**
 * Faux serveur Resend pour les tests : enregistre les requêtes et peut simuler une panne.
 *  POST /emails           → 200 {id} (ou l'état simulé)
 *  GET  /__requests       → liste des e-mails reçus
 *  POST /__mode {mode}    → "ok" | "down" (503) | "invalid" (422)
 *  POST /__reset          → vide la liste et remet « ok »
 */
export const MOCK_PORT = 3199;
export const MOCK_URL = `http://localhost:${MOCK_PORT}`;

export function startMockResend(): Promise<() => Promise<void>> {
  const received: unknown[] = [];
  let mode: "ok" | "down" | "invalid" = "ok";
  let n = 0;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const send = (status: number, json: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(json));
      };
      if (req.method === "POST" && req.url === "/emails") {
        const payload = JSON.parse(body || "{}");
        received.push({ ...payload, authorization: req.headers.authorization, at: Date.now(), outcome: mode });
        if (mode === "down") return send(503, { message: "Service indisponible" });
        if (mode === "invalid") return send(422, { message: "Adresse invalide" });
        return send(200, { id: `mock-${++n}` });
      }
      if (req.url === "/__requests") return send(200, received);
      if (req.method === "POST" && req.url === "/__mode") {
        mode = JSON.parse(body).mode;
        return send(200, { mode });
      }
      if (req.method === "POST" && req.url === "/__reset") {
        received.length = 0;
        mode = "ok";
        return send(200, {});
      }
      send(404, {});
    });
  });
  return new Promise((resolve) => server.listen(MOCK_PORT, () => resolve(() => new Promise<void>((r) => server.close(() => r())))));
}

export type Sent = { from: string; to: string[]; reply_to?: string; subject: string; text: string; html: string; authorization?: string; outcome: string };
export const mockEmails = async (): Promise<Sent[]> => (await fetch(`${MOCK_URL}/__requests`)).json();
export const mockMode = (mode: "ok" | "down" | "invalid") => fetch(`${MOCK_URL}/__mode`, { method: "POST", body: JSON.stringify({ mode }) });
export const mockReset = () => fetch(`${MOCK_URL}/__reset`, { method: "POST" });
export async function lastMailTo(to: string): Promise<Sent> {
  const all = (await mockEmails()).filter((m) => m.to.includes(to));
  if (!all.length) throw new Error(`Aucun e-mail pour ${to}`);
  return all.at(-1)!;
}
