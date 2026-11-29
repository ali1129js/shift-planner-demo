import { z } from 'zod';
import {
  AbsenceSchema,
  AssignmentSchema,
  IsoDateSchema,
  LINES,
  ROTATION_DIRECTIONS,
  type Absence,
  type Assignment,
  type IsoDate,
  type Person,
  type RotationDirection,
} from './domain';
import { isoWeek, isoWeekYear } from './components/format';
import type { LineNames } from './settings';

/** Bump when the backup format changes; older readers then refuse the file instead of guessing. */
export const BACKUP_VERSION = 1;
export const BACKUP_APP = 'shift-planner-demo';

export interface Backup {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  /** Monday the demo data was generated for. Absences and covers only make sense for that week. */
  referenceDate: IsoDate;
  absences: Absence[];
  covers: Assignment[];
  lineNames: LineNames;
  rotation: RotationDirection;
}

const BackupSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  referenceDate: IsoDateSchema,
  absences: z.array(AbsenceSchema),
  covers: z.array(AssignmentSchema),
  lineNames: z.record(z.string(), z.string().max(40)),
  rotation: z.enum(ROTATION_DIRECTIONS),
});

export function createBackup(state: Omit<Backup, 'app' | 'version'>): Backup {
  return { app: BACKUP_APP, version: BACKUP_VERSION, ...state };
}

export function backupFilename(referenceDate: IsoDate): string {
  const week = String(isoWeek(referenceDate)).padStart(2, '0');
  return `schichtplan-sicherung-${isoWeekYear(referenceDate)}-W${week}.json`;
}

export function backupToJson(backup: Backup): string {
  return JSON.stringify(backup, null, 2);
}

export type BackupResult = { ok: true; backup: Backup } | { ok: false; error: string };

const fail = (error: string): BackupResult => ({ ok: false, error });

/**
 * Checks backup text against the schema and the current demo data. Nothing is applied here:
 * the caller replaces its state only when this returns ok, so a bad file changes nothing.
 */
export function parseBackup(
  text: string,
  ctx: { referenceDate: IsoDate; people: readonly Person[] },
): BackupResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail('Die Datei ist kein gültiges JSON.');
  }
  const parsed = BackupSchema.safeParse(json);
  if (!parsed.success) {
    const where = parsed.error.issues[0]?.path.join('.') || 'Datei';
    return fail(`Keine gültige Sicherung (Problem bei „${where}“).`);
  }
  const data = parsed.data;
  if (data.referenceDate !== ctx.referenceDate) {
    return fail(
      `Die Sicherung gehört zur Woche ab ${data.referenceDate}, die Demo läuft für ${ctx.referenceDate}.`,
    );
  }
  const ids = new Set(ctx.people.map((p) => p.id));
  const unknown = [...data.absences.map((a) => a.personId), ...data.covers.map((c) => c.personId)]
    .filter((id) => !ids.has(id))
    .at(0);
  if (unknown !== undefined)
    return fail(`Die Sicherung nennt eine unbekannte Person („${unknown}“).`);

  const lineIds = new Set(LINES.map((l) => l.id as string));
  const badLine = Object.keys(data.lineNames).find((k) => !lineIds.has(k));
  if (badLine !== undefined)
    return fail(`Die Sicherung nennt eine unbekannte Linie („${badLine}“).`);

  const lineNames = Object.fromEntries(
    LINES.map((l) => [l.id, data.lineNames[l.id]?.trim() || l.name]),
  ) as LineNames;
  const covers = data.covers.filter(
    (c, i, all) =>
      all.findIndex(
        (x) =>
          x.date === c.date &&
          x.shift === c.shift &&
          x.line === c.line &&
          x.role === c.role &&
          x.personId === c.personId,
      ) === i,
  );
  return { ok: true, backup: { ...data, covers, lineNames } };
}
