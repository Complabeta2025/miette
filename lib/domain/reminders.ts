import { minutesUntil } from "./time";

/** Faut-il envoyer le rappel maintenant ? (fenêtre : de H−reminderMinutes jusqu'à l'heure limite) */
export function needsReminder(p: {
  cutoff: string;
  reminderMinutes: number;
  now: Date;
  declared: boolean;
  closedToday: boolean;
  alreadySent: boolean;
}): boolean {
  if (p.declared || p.closedToday || p.alreadySent) return false;
  const left = minutesUntil(p.cutoff, p.now);
  return left > 0 && left <= p.reminderMinutes;
}
