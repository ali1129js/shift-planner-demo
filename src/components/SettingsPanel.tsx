import { LINES, ROTATION_DIRECTIONS, ROTATION_LABELS, type RotationDirection } from '../domain';
import type { LineNames } from '../settings';

interface Props {
  names: LineNames;
  onChange: (names: LineNames) => void;
  onReset: () => void;
  rotation: RotationDirection;
  onRotation: (rotation: RotationDirection) => void;
}

export function SettingsPanel({ names, onChange, onReset, rotation, onRotation }: Props) {
  return (
    <details className="settings">
      <summary>Einstellungen</summary>
      <fieldset>
        <legend>Liniennamen</legend>
        <p className="hint">
          Nur in diesem Browser gespeichert (localStorage). Wird nicht geteilt oder hochgeladen.
        </p>
        {LINES.map((l) => (
          <label key={l.id} className="field">
            {l.name}{' '}
            <input
              type="text"
              maxLength={40}
              value={names[l.id]}
              onChange={(e) => onChange({ ...names, [l.id]: e.target.value })}
            />
          </label>
        ))}
        <button type="button" className="btn" onClick={onReset}>
          Liniennamen zurücksetzen
        </button>
      </fieldset>
      <fieldset>
        <legend>Schichtrotation</legend>
        <p className="hint">
          Rückwärts ist die Standardeinstellung. Die Wahl ändert die Schichtfolge der Gruppen und
          wird nur in diesem Browser gespeichert; es wird keine Variante erzwungen.
        </p>
        {ROTATION_DIRECTIONS.map((d) => (
          <label key={d} className="field">
            <input
              type="radio"
              name="rotation"
              value={d}
              checked={rotation === d}
              onChange={() => onRotation(d)}
            />{' '}
            {ROTATION_LABELS[d]}
          </label>
        ))}
      </fieldset>
    </details>
  );
}
