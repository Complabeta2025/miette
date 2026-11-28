import "server-only";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { needsReminder } from "@/lib/domain/reminders";
import { dayToDate, parisDay, parisWeekday } from "@/lib/domain/time";
import { appUrl, queueEmail } from "@/lib/notifications";
import { getSettings } from "./settings";

/** Envoie les rappels de déclaration dus ; idempotent par (boulangerie, jour) via le journal */
export async function sendDueReminders(now = new Date()) {
  const day = parisDay(now);
  const weekday = parisWeekday(now);
  const settings = await getSettings();
  const bakeries = await prisma.bakery.findMany({
    where: { active: true },
    include: {
      declarations: { where: { date: dayToDate(day) }, select: { id: true } },
      closures: { where: { date: dayToDate(day) }, select: { id: true } },
    },
  });
  const sent: string[] = [];
  for (const b of bakeries) {
    const alreadySent =
      (await prisma.auditLog.count({
        where: { action: "RAPPEL_ENVOYE", entity: "Bakery", entityId: b.id, payload: { path: ["day"], equals: day } },
      })) > 0;
    const due = needsReminder({
      cutoff: b.declarationCutoff,
      reminderMinutes: settings.reminderMinutesBefore,
      now,
      declared: b.declarations.length > 0,
      closedToday: b.closedDays.includes(weekday) || b.closures.length > 0,
      alreadySent,
    });
    if (!due || !b.email) continue;
    await queueEmail({ kind: "reminder", to: b.email, dedupeKey: `reminder:${b.id}:${day}`, data: { cutoff: b.declarationCutoff.replace(":", " h "), url: appUrl("/boulangerie") } });
    await audit({ actorId: null, action: "RAPPEL_ENVOYE", entity: "Bakery", entityId: b.id, payload: { day } });
    sent.push(b.name);
  }
  return { day, sent };
}
