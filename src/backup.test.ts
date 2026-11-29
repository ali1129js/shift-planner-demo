import { describe, expect, it } from 'vitest';
import {
  BACKUP_APP,
  BACKUP_VERSION,
  backupFilename,
  backupToJson,
  createBackup,
  parseBackup,
} from './backup';
import { defaultLineNames } from './settings';
import { generateDemoData, type Assignment } from './domain';

const REF = '2026-10-26';
const { people, absences } = generateDemoData({ referenceDate: REF });
const ctx = { referenceDate: REF, people };
const person = people[0];
if (!person) throw new Error('demo data has no people');
const cover: Assignment = {
  date: REF,
  shift: 'early',
  line: '1',
  role: 'secondary',
  personId: person.id,
};
const backup = () =>
  createBackup({
    referenceDate: REF,
    absences,
    covers: [cover],
    lineNames: { ...defaultLineNames(), '2': 'Packer West' },
    rotation: 'forward',
  });
const raw = (over: Record<string, unknown>) => JSON.stringify({ ...backup(), ...over });

describe('backup round trip', () => {
  it('exports versioned JSON and imports exactly the same state', () => {
    const json = backupToJson(backup());
    expect(JSON.parse(json)).toMatchObject({ app: BACKUP_APP, version: BACKUP_VERSION });
    const res = parseBackup(json, ctx);
    expect(res).toEqual({ ok: true, backup: backup() });
  });

  it('names the file after the ISO week', () => {
    expect(backupFilename(REF)).toBe('schichtplan-sicherung-2026-W44.json');
  });

  it('fills missing line names with the defaults and drops duplicate covers', () => {
    const res = parseBackup(raw({ lineNames: { '3': '  Nord  ' }, covers: [cover, cover] }), ctx);
    if (!res.ok) throw new Error(res.error);
    expect(res.backup.lineNames).toEqual({ ...defaultLineNames(), '3': 'Nord' });
    expect(res.backup.covers).toHaveLength(1);
  });
});

describe('backup rejects bad files', () => {
  const bad = (text: string) => {
    const res = parseBackup(text, ctx);
    expect(res.ok).toBe(false);
    return res.ok ? '' : res.error;
  };
  it('rejects text that is not JSON', () => {
    expect(bad('{nope')).toMatch(/kein gültiges JSON/);
  });
  it('rejects JSON of the wrong shape, another app or another version', () => {
    expect(bad('[]')).toMatch(/Keine gültige Sicherung/);
    expect(bad(raw({ app: 'other' }))).toMatch(/Keine gültige Sicherung/);
    expect(bad(raw({ version: 2 }))).toMatch(/version/);
    expect(bad(raw({ rotation: 'sideways' }))).toMatch(/rotation/);
    expect(bad(raw({ absences: [{ id: 'x' }] }))).toMatch(/absences/);
  });
  it('rejects a backup for another week', () => {
    expect(bad(raw({ referenceDate: '2026-11-02' }))).toMatch(/2026-11-02/);
  });
  it('rejects unknown people and unknown lines', () => {
    expect(bad(raw({ covers: [{ ...cover, personId: 'ghost' }] }))).toMatch(/ghost/);
    expect(bad(raw({ lineNames: { '9': 'x' } }))).toMatch(/Linie/);
  });
  it('rejects line names that are too long', () => {
    expect(bad(raw({ lineNames: { '1': 'x'.repeat(41) } }))).toMatch(/lineNames/);
  });
});
