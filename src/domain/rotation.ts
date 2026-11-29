import { CREW_IDS, type CrewId, type IsoDate, type ShiftType } from './schemas';
import { daysBetween, mondayOf } from './dates';

export const ROTATION_DIRECTIONS = ['backward', 'forward'] as const;
export type RotationDirection = (typeof ROTATION_DIRECTIONS)[number];
export const DEFAULT_ROTATION: RotationDirection = 'backward';

export const ROTATION_LABELS: Readonly<Record<RotationDirection, string>> = {
  backward: 'Rückwärts (Früh -> Nacht -> Spät)',
  forward: 'Vorwärts (Früh -> Spät -> Nacht)',
};

/**
 * Order each crew moves through, week by week. Ali's plant uses a backward rotation
 * (Early -> Night -> Late), which stays the default. Forward (Early -> Late -> Night) is
 * selectable. Neither is enforced as "good" or "bad", only described.
 */
export const ROTATION_ORDERS: Readonly<Record<RotationDirection, readonly ShiftType[]>> = {
  backward: ['early', 'night', 'late'],
  forward: ['early', 'late', 'night'],
};

/** The default (backward) order. */
export const ROTATION_ORDER: readonly ShiftType[] = ROTATION_ORDERS.backward;

/** Reference Monday on which Crew 1 works Early, Crew 2 Night, Crew 3 Late. */
export const ROTATION_EPOCH: IsoDate = '2026-01-05';

export const ROTATION_NOTE =
  'Dieser Plan nutzt eine Rückwärtsrotation (Früh -> Nacht -> Spät). Arbeitsmedizinische ' +
  'Empfehlungen raten meist zur Vorwärtsrotation (Früh -> Spät -> Nacht), die mehr Erholung ' +
  'zwischen den Blöcken bietet. Nur zur Information; wird nicht erzwungen.';

export const ROTATION_NOTE_FORWARD =
  'Dieser Plan nutzt eine Vorwärtsrotation (Früh -> Spät -> Nacht), die arbeitsmedizinisch ' +
  'meist empfohlen wird, weil sie mehr Erholung zwischen den Blöcken bietet. Die Rückwärtsrotation ' +
  '(Früh -> Nacht -> Spät) lässt sich in den Einstellungen wählen. Nur zur Information; wird nicht erzwungen.';

/** Informational note that matches the selected direction. */
export function rotationNote(direction: RotationDirection = DEFAULT_ROTATION): string {
  return direction === 'forward' ? ROTATION_NOTE_FORWARD : ROTATION_NOTE;
}

export function weekNumberSinceEpoch(date: IsoDate, epoch: IsoDate = ROTATION_EPOCH): number {
  return Math.floor(daysBetween(mondayOf(epoch), mondayOf(date)) / 7);
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

/** Shift a crew works in the week containing `date`. */
export function shiftForCrew(
  crewId: CrewId,
  date: IsoDate,
  direction: RotationDirection = DEFAULT_ROTATION,
  epoch: IsoDate = ROTATION_EPOCH,
): ShiftType {
  const order = ROTATION_ORDERS[direction];
  const crewIndex = CREW_IDS.indexOf(crewId);
  const week = weekNumberSinceEpoch(date, epoch);
  const shift = order[mod(crewIndex + week, order.length)];
  if (!shift) throw new Error('Rotationsreihenfolge ist leer');
  return shift;
}

/** Which crew works which shift in the week containing `date`. */
export function rotationForWeek(
  date: IsoDate,
  direction: RotationDirection = DEFAULT_ROTATION,
  epoch: IsoDate = ROTATION_EPOCH,
): Record<ShiftType, CrewId> {
  const result: Partial<Record<ShiftType, CrewId>> = {};
  for (const crew of CREW_IDS) result[shiftForCrew(crew, date, direction, epoch)] = crew;
  return result as Record<ShiftType, CrewId>;
}

export function crewForShift(
  shift: ShiftType,
  date: IsoDate,
  direction: RotationDirection = DEFAULT_ROTATION,
  epoch: IsoDate = ROTATION_EPOCH,
): CrewId {
  return rotationForWeek(date, direction, epoch)[shift];
}
