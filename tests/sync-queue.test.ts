import { describe, expect, it } from "vitest";
import { classifyStatus, flushQueue, type QueuedAction, type QueueStore } from "@/lib/client/sync-core";
import { stopUpdateSchema } from "@/lib/validation/stop";

function memoryStore(items: QueuedAction[]): QueueStore & { map: Map<string, QueuedAction> } {
  const map = new Map(items.map((i) => [i.id, i]));
  return {
    map,
    async all() { return [...map.values()]; },
    async put(a) { map.set(a.id, a); },
    async remove(id) { map.delete(id); },
  };
}
const action = (id: string, t: string): QueuedAction => ({ id, url: "/x", payload: { clientId: id }, createdAt: t, attempts: 0 });

describe("file de synchronisation hors ligne", () => {
  it("envoie dans l'ordre chronologique et vide la file", async () => {
    const store = memoryStore([action("b", "2026-11-27T18:10:00Z"), action("a", "2026-11-27T18:00:00Z")]);
    const order: string[] = [];
    const r = await flushQueue(store, async (a) => { order.push(a.id); return { ok: true, retry: false }; });
    expect(order).toEqual(["a", "b"]);
    expect(r).toEqual({ sent: 2, failed: 0, remaining: 0 });
  });

  it("s'arrête et garde tout si le réseau tombe", async () => {
    const store = memoryStore([action("a", "1"), action("b", "2")]);
    const r = await flushQueue(store, async () => { throw new Error("Failed to fetch"); });
    expect(r.remaining).toBe(2);
    expect(store.map.get("a")!.attempts).toBe(1);
    expect(store.map.get("b")!.attempts).toBe(0);
  });

  it("marque une action refusée définitivement sans bloquer les suivantes", async () => {
    const store = memoryStore([action("a", "1"), action("b", "2")]);
    const r = await flushQueue(store, async (a) => (a.id === "a" ? { ok: false, retry: false, error: "invalide" } : { ok: true, retry: false }));
    expect(r).toEqual({ sent: 1, failed: 1, remaining: 1 });
    expect(store.map.get("a")!.rejected).toBe(true);
    // Une action refusée n'est plus renvoyée
    let calls = 0;
    await flushQueue(store, async () => { calls++; return { ok: true, retry: false }; });
    expect(calls).toBe(0);
  });

  it("classe les statuts HTTP", () => {
    expect(classifyStatus(200)).toEqual({ ok: true, retry: false });
    expect(classifyStatus(422).retry).toBe(false);
    expect(classifyStatus(401).retry).toBe(true); // session expirée : réessayer après reconnexion
    expect(classifyStatus(503).retry).toBe(true);
  });
});

describe("validation d'un enlèvement", () => {
  const base = { clientId: "12345678-abcd", collectedAt: "2026-11-27T17:45:00.000Z" };
  it("un enlèvement exige un poids et le contrôle visuel", () => {
    expect(stopUpdateSchema.safeParse({ ...base, status: "COLLECTE", weights: [{ category: "PAIN", kg: 4 }], visualCheckOk: true }).success).toBe(true);
    expect(stopUpdateSchema.safeParse({ ...base, status: "COLLECTE", weights: [], visualCheckOk: true }).success).toBe(false);
    expect(stopUpdateSchema.safeParse({ ...base, status: "COLLECTE", weights: [{ category: "PAIN", kg: 4 }] }).success).toBe(false);
  });
  it("« absent / fermé » n'exige pas de poids mais exige un motif", () => {
    expect(stopUpdateSchema.safeParse({ ...base, status: "ABSENT" }).success).toBe(false);
    expect(stopUpdateSchema.safeParse({ ...base, status: "ABSENT", reason: "FERME" }).success).toBe(true);
  });
  it("un statut sans collecte refuse tout poids (pas de faux poids sur un refus ou une absence)", () => {
    const w = [{ category: "PAIN", kg: 3 }];
    expect(stopUpdateSchema.safeParse({ ...base, status: "REFUSE", reason: "NON_CONFORME", weights: w }).success).toBe(false);
  });
  it("collecte partielle : poids, contrôle visuel et motif obligatoires ; « autre » exige une note", () => {
    const w = [{ category: "PAIN", kg: 3 }];
    const ok = { ...base, status: "PARTIEL", weights: w, visualCheckOk: true };
    expect(stopUpdateSchema.safeParse(ok).success).toBe(false);
    expect(stopUpdateSchema.safeParse({ ...ok, reason: "CAPACITE" }).success).toBe(true);
    expect(stopUpdateSchema.safeParse({ ...ok, reason: "AUTRE" }).success).toBe(false);
    expect(stopUpdateSchema.safeParse({ ...ok, reason: "AUTRE", notes: "précision" }).success).toBe(true);
  });
});

describe("cloisonnement de la file par compte", () => {
  it("n'envoie jamais l'action d'un autre compte et la conserve intacte", async () => {
    const store = memoryStore([
      { ...action("a", "1"), ownerId: "user-1" },
      { ...action("b", "2"), ownerId: "user-2" },
    ]);
    const sent: string[] = [];
    const r = await flushQueue(store, async (x) => { sent.push(x.id); return { ok: true, retry: false }; }, "user-2");
    expect(sent).toEqual(["b"]);
    expect(r.remaining).toBe(0);
    // L'opération du premier compte reste en attente, non modifiée
    expect(store.map.get("a")).toMatchObject({ ownerId: "user-1", attempts: 0 });
    const r2 = await flushQueue(store, async (x) => { sent.push(x.id); return { ok: true, retry: false }; }, "user-1");
    expect(sent).toEqual(["b", "a"]);
    expect(r2.remaining).toBe(0);
  });
});
