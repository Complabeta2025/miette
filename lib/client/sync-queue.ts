"use client";

import { createStore, del, entries, set } from "idb-keyval";
import { classifyStatus, flushQueue, type QueuedAction, type QueueStore } from "./sync-core";

const idb = typeof indexedDB !== "undefined" ? createStore("loopain-sync", "queue") : null;
const EVENT = "loopain:queue-changed";

/** Compte connecté sur cet appareil : la file est cloisonnée par compte */
let owner: string | undefined;
export function setSyncOwner(id: string | undefined) {
  owner = id;
  window.dispatchEvent(new Event(EVENT));
}

const store: QueueStore = {
  async all() {
    if (!idb) return [];
    return (await entries<string, QueuedAction>(idb)).map(([, v]) => v);
  },
  async put(a) {
    if (idb) await set(a.id, a, idb);
  },
  async remove(id) {
    if (idb) await del(id, idb);
  },
};

function notify() {
  window.dispatchEvent(new Event(EVENT));
}

async function send(a: QueuedAction) {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(a.payload));
  if (a.photo) fd.set("photo", a.photo, "photo.jpg");
  const res = await fetch(a.url, { method: "POST", body: fd, credentials: "same-origin", redirect: "manual" });
  // Une redirection (vers la page de connexion, par ex.) n'est PAS un succès : l'action reste en file, à reprendre après reconnexion
  if (res.redirected || res.type === "opaqueredirect") return { ok: false, retry: true, error: "Session expirée : reconnectez-vous, l'enregistrement est conservé sur l'appareil." };
  const c = classifyStatus(res.status);
  let error: string | undefined;
  if (!c.ok) error = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `Erreur ${res.status}`;
  return { ...c, error };
}

let flushing: Promise<Awaited<ReturnType<typeof flushQueue>>> | null = null;
export async function flush() {
  if (flushing) return flushing;
  if (!owner) return { sent: 0, failed: 0, remaining: 0 };
  flushing = flushQueue(store, send, owner).finally(() => {
    flushing = null;
    notify();
  });
  return flushing;
}

/**
 * Soumet une action : envoi immédiat si possible, sinon mise en file (IndexedDB)
 * et envoi automatique au retour du réseau. Renvoie « sent » ou « queued ».
 */
export async function submit(url: string, payload: { clientId: string } & Record<string, unknown>, photo?: Blob | null): Promise<{ result: "sent" | "queued" | "error"; error?: string }> {
  const action: QueuedAction = { id: payload.clientId, url, payload, photo: photo ?? null, createdAt: new Date().toISOString(), attempts: 0, ownerId: owner };
  if (navigator.onLine) {
    try {
      const r = await send(action);
      if (r.ok) return { result: "sent" };
      if (!r.retry) return { result: "error", error: r.error };
      if (r.error?.startsWith("Session expirée")) {
        await store.put(action);
        notify();
        return { result: "queued", error: r.error };
      }
    } catch {
      // réseau coupé : on passe en file d'attente
    }
  }
  await store.put(action);
  notify();
  return { result: "queued" };
}

export async function pending(): Promise<QueuedAction[]> {
  return (await store.all()).filter((a) => a.ownerId === owner);
}

export async function discard(id: string) {
  await store.remove(id);
  notify();
}

export function onQueueChange(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
