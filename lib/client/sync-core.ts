/**
 * File de synchronisation hors ligne — logique pure (stockage injecté), testée par Vitest.
 * Chaque action porte un `clientId` : le serveur l'utilise pour ignorer les rejeux.
 */
export interface QueuedAction {
  id: string; // = clientId
  url: string;
  payload: unknown;
  photo?: Blob | null;
  createdAt: string;
  attempts: number;
  lastError?: string;
  /** Refus définitif du serveur : n'est plus renvoyé automatiquement */
  rejected?: boolean;
  /** Compte propriétaire de l'action : une action n'est jamais envoyée ni affichée pour un autre compte */
  ownerId?: string;
}

export interface QueueStore {
  all(): Promise<QueuedAction[]>;
  put(a: QueuedAction): Promise<void>;
  remove(id: string): Promise<void>;
}

export type Sender = (a: QueuedAction) => Promise<{ ok: boolean; retry: boolean; error?: string }>;

/** Envoie les actions en attente dans l'ordre ; s'arrête à la première erreur réseau */
export async function flushQueue(store: QueueStore, send: Sender, ownerId?: string): Promise<{ sent: number; failed: number; remaining: number }> {
  const mine = (a: QueuedAction) => ownerId === undefined || a.ownerId === ownerId;
  const items = (await store.all()).filter((a) => !a.rejected && mine(a)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let sent = 0;
  let failed = 0;
  for (const item of items) {
    let r: Awaited<ReturnType<Sender>>;
    try {
      r = await send(item);
    } catch (e) {
      r = { ok: false, retry: true, error: e instanceof Error ? e.message : String(e) };
    }
    if (r.ok) {
      await store.remove(item.id);
      sent++;
      continue;
    }
    if (!r.retry) {
      // Erreur définitive (validation, droits) : on garde l'action pour affichage, sans boucler
      await store.put({ ...item, attempts: item.attempts + 1, lastError: r.error ?? "Refusé par le serveur", rejected: true });
      failed++;
      continue;
    }
    await store.put({ ...item, attempts: item.attempts + 1, lastError: r.error });
    break; // réseau indisponible : on réessaiera plus tard
  }
  return { sent, failed, remaining: (await store.all()).filter(mine).length };
}

/** Le serveur renvoie 4xx pour une erreur définitive (sauf 401/408/429), 5xx pour réessayer */
export function classifyStatus(status: number): { ok: boolean; retry: boolean } {
  if (status >= 200 && status < 300) return { ok: true, retry: false };
  if (status === 401 || status === 408 || status === 429 || status >= 500) return { ok: false, retry: true };
  return { ok: false, retry: false };
}
