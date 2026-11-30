// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { StatusBadge } from './components/StatusBadge';
import { COVERS_KEY } from './covers';
import { createBackup } from './backup';
import { generateDemoData } from './domain';
import { ABSENCES_KEY } from './absences';
import { LINE_NAMES_KEY, ROTATION_KEY, defaultLineNames } from './settings';

const TODAY = '2026-10-26'; // Monday, week 44

const chips = () =>
  screen.getAllByRole('button', {
    name: /^(Mo|Di|Mi|Do|Fr)\., \d\d\. \w{3}\. (Früh|Spät|Nacht): /,
  });
const cards = () => screen.getAllByRole('region', { name: /^Linie \d|^.+: (OK|Warnung|Fehler)/ });

beforeEach(() => localStorage.clear());

describe('line-first shift view', () => {
  it('shows one shift with 4 line cards in order and fixed role rows', () => {
    render(<App today={TODAY} />);
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Mo\., 26\. Okt\. · Früh 05:45–14:00 · Gruppe \d im Dienst$/,
      }),
    ).toBeInTheDocument();
    const headings = within(screen.getByRole('main'))
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(['Linie 1', 'Linie 2', 'Linie 3', 'Linie 4']);
    const first = cards()[0];
    if (!first) throw new Error('no card');
    expect(
      within(first)
        .getAllByRole('term')
        .map((t) => t.textContent),
    ).toEqual(['Linienleiter', 'Mechaniker', 'Primär', 'Sekundär']);
  });

  it('switches day and shift with tabs and shows times and crew', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.click(
      within(screen.getByRole('group', { name: 'Tag' })).getByRole('button', {
        name: 'Mi., 28. Okt.',
      }),
    );
    await user.click(
      within(screen.getByRole('group', { name: 'Schicht' })).getByRole('button', {
        name: /^Nacht/,
      }),
    );
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /Mi\., 28\. Okt\. · Nacht 21:45–06:00 · Gruppe \d im Dienst/,
      }),
    ).toBeInTheDocument();
  });

  it('shows a 15-chip week strip with text status and a week summary', () => {
    render(<App today={TODAY} />);
    expect(chips()).toHaveLength(15);
    for (const c of chips()) expect(c.textContent).toMatch(/^(✓ OK|! \d+ Warn\.|✕ \d+ Fehl\.)$/);
    expect(screen.getByText(/Diese Woche: \d+ Fehler, \d+ Warnungen/)).toBeInTheDocument();
  });

  it('selects a day and shift by clicking a chip', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.click(screen.getByRole('button', { name: /^Do\., 29\. Okt\. Spät: / }));
    expect(
      screen.getByRole('heading', { level: 2, name: /Do\., 29\. Okt\. · Spät/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Do\., 29\. Okt\. Spät: / })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('navigates weeks', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.click(screen.getByRole('button', { name: /Nächste Woche/ }));
    expect(screen.getByRole('heading', { name: /KW 45: 02\. Nov\. 2026/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Diese Woche' }));
    expect(screen.getByRole('heading', { name: /KW 44/ })).toBeInTheDocument();
  });

  it('shows the coming week when opened on a Sunday', () => {
    render(<App today="2026-10-25" />);
    expect(screen.getByRole('heading', { name: /KW 44: 26\. Okt\. 2026/ })).toBeInTheDocument();
  });
});

describe('STL badge and shift tint', () => {
  it('shows the STL on duty in a prominent badge', () => {
    render(<App today={TODAY} />);
    const badge = screen.getByRole('note', { name: /^STL im Dienst: \w+ \w+$/ });
    expect(badge).toHaveClass('stl-present');
    expect(within(badge).getByText('STL')).toBeInTheDocument();
  });

  it('shows a warning badge with the absent name when the STL is absent', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    for (const chip of chips()) {
      await user.click(chip);
      if (screen.queryByRole('note', { name: /^Warnung: Kein STL im Dienst/ })) break;
    }
    const badge = screen.getByRole('note', {
      name: /^Warnung: Kein STL im Dienst, .+ ist abwesend$/,
    });
    expect(badge).toHaveClass('stl-absent');
    expect(within(badge).getByText('Kein STL im Dienst')).toBeInTheDocument();
    expect(within(badge).getByText(/\(abwesend\)$/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Status Warnung' }).closest('li')).toHaveTextContent(
      'Kein STL im Dienst',
    );
  });

  it('marks the shift area with the selected shift and labels shift tabs with icons', async () => {
    const user = userEvent.setup();
    const { container } = render(<App today={TODAY} />);
    const area = () => container.querySelector('main.shift-area');
    expect(area()).toHaveAttribute('data-shift', 'early');
    expect(area()).toHaveClass('shift-early');
    await user.click(
      within(screen.getByRole('group', { name: 'Schicht' })).getByRole('button', { name: /Nacht/ }),
    );
    expect(area()).toHaveAttribute('data-shift', 'night');
    expect(area()).toHaveClass('shift-night');
    const tabs = within(screen.getByRole('group', { name: 'Schicht' })).getAllByRole('button');
    expect(tabs.map((t) => t.textContent?.slice(0, 2))).toEqual(['☀️', '🌇', '🌙']);
    expect(tabs[2]).toHaveClass('shift-night');
  });
});

describe('empty slots and cover', () => {
  async function openFirstErrorShift() {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    const errChip = screen.getAllByRole('button', { name: /: Fehler,/ })[0];
    if (!errChip) throw new Error('demo data has no error shift');
    await user.click(errChip);
    return user;
  }

  it('renders a missing slot as an error with text and an error card header', async () => {
    await openFirstErrorShift();
    const missing = screen.getAllByRole('button', {
      name: /: fehlt \(Fehler\)\. Vertretung finden/,
    });
    expect(missing.length).toBeGreaterThan(0);
    expect(missing[0]).toHaveTextContent('✕ — fehlt');
    expect(screen.getAllByRole('img', { name: /^Status Fehler: Kein / }).length).toBeGreaterThan(0);
  });

  it('opens the panel with the role preselected and accepts a suggestion', async () => {
    const user = await openFirstErrorShift();
    const slot = screen.getAllByRole('button', {
      name: /: fehlt \(Fehler\)\. Vertretung finden/,
    })[0];
    if (!slot) throw new Error('no slot');
    const role = /^(.+?): fehlt/.exec(slot.getAttribute('aria-label') ?? '')?.[1] ?? '';
    await user.click(slot);
    const panel = screen.getByRole('complementary');
    expect(
      within(panel).getByText(/Die App macht nur Vorschläge\. Du als Planer entscheidest/),
    ).toBeInTheDocument();
    expect(within(panel).getByRole('combobox', { name: /Zu besetzende Rolle/ })).toHaveDisplayValue(
      new RegExp(`^${role}`),
    );

    const accept = within(panel).getAllByRole('button', { name: / übernehmen$/ })[0];
    if (!accept) throw new Error('no suggestion');
    const name = /^(.+) als /.exec(accept.getAttribute('aria-label') ?? '')?.[1] ?? '';
    await user.click(accept);
    expect(within(panel).getByText('vom Planer hinzugefügt')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(
      screen.getByRole('button', { name: new RegExp(`^${role}: ${name}\\.`) }),
    ).toBeInTheDocument();
    expect(screen.getByText(/1 Vertretung\(en\) von dir hinzugefügt/)).toBeInTheDocument();
  });

  it('keeps an accepted cover on the line card after a remount and drops the old note', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App today={TODAY} />);
    const errChip = screen.getAllByRole('button', { name: /: Fehler,/ })[0];
    if (!errChip) throw new Error('demo data has no error shift');
    const chipName = (errChip.getAttribute('aria-label') ?? errChip.textContent ?? '').split(
      ':',
    )[0];
    await user.click(errChip);
    const slot = screen.getAllByRole('button', {
      name: /: fehlt \(Fehler\)\. Vertretung finden/,
    })[0];
    if (!slot) throw new Error('no slot');
    const role = /^(.+?): fehlt/.exec(slot.getAttribute('aria-label') ?? '')?.[1] ?? '';
    await user.click(slot);
    const accept = screen.getAllByRole('button', { name: / übernehmen$/ })[0];
    if (!accept) throw new Error('no suggestion');
    const name = /^(.+) als /.exec(accept.getAttribute('aria-label') ?? '')?.[1] ?? '';
    await user.click(accept);
    await user.keyboard('{Escape}');
    expect(screen.queryByText(/noch nicht gespeichert/)).toBeNull();
    const stored = JSON.parse(localStorage.getItem(COVERS_KEY) ?? '{}');
    expect(stored).toMatchObject({ version: 1, referenceDate: TODAY });
    expect(stored.covers).toHaveLength(1);
    unmount();

    render(<App today={TODAY} />);
    expect(screen.getByText(/1 Vertretung\(en\) von dir hinzugefügt/)).toBeInTheDocument();
    const again = screen
      .getAllByRole('button', { name: /^(Mo|Di|Mi|Do|Fr)\., / })
      .find((b) =>
        (b.getAttribute('aria-label') ?? b.textContent ?? '').startsWith(`${chipName}:`),
      );
    if (!again) throw new Error(`chip ${chipName} not found`);
    await user.click(again);
    expect(
      screen.getByRole('button', { name: new RegExp(`^${role}: ${name}\\.`) }),
    ).toBeInTheDocument();
  });

  it('suggests a same-crew spare first', async () => {
    const user = await openFirstErrorShift();
    const slot = screen.getAllByRole('button', { name: /^Sekundär: / })[0];
    if (!slot) throw new Error('no secondary');
    await user.click(slot);
    const firstSuggestion = within(
      screen.getByRole('list', { name: 'Sortierte Vertretungsvorschläge' }),
    ).getAllByRole('listitem')[0];
    expect(firstSuggestion).toHaveTextContent('Gleiche Rolle, gleiche Gruppe');
  });

  it('reset clears accepted covers and closes the panel', async () => {
    const user = await openFirstErrorShift();
    const slot = screen.getAllByRole('button', { name: /Vertretung finden/ })[0];
    if (!slot) throw new Error('no slot');
    await user.click(slot);
    const accept = screen.getAllByRole('button', { name: / übernehmen$/ })[0];
    if (!accept) throw new Error('no suggestion');
    await user.click(accept);
    expect(localStorage.getItem(COVERS_KEY)).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.queryByText(/von dir hinzugefügt/)).toBeNull();
    expect(localStorage.getItem(COVERS_KEY)).toBeNull();
  });
});

describe('demo reset confirmation', () => {
  async function acceptACover() {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    const errChip = screen.getAllByRole('button', { name: /: Fehler,/ })[0];
    if (!errChip) throw new Error('demo data has no error shift');
    await user.click(errChip);
    const slot = screen.getAllByRole('button', { name: /Vertretung finden/ })[0];
    if (!slot) throw new Error('no slot');
    await user.click(slot);
    const accept = screen.getAllByRole('button', { name: / übernehmen$/ })[0];
    if (!accept) throw new Error('no suggestion');
    await user.click(accept);
    expect(screen.getByText(/von dir hinzugefügt/)).toBeInTheDocument();
    return user;
  }

  it('cancel and Escape leave absences, covers and the week unchanged', async () => {
    const user = await acceptACover();
    await user.click(screen.getByRole('button', { name: /Nächste Woche/ }));
    expect(screen.getByRole('heading', { level: 2, name: /KW 45/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    expect(screen.getByRole('dialog', { name: 'Demo zurücksetzen?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/von dir hinzugefügt/)).toBeInTheDocument();
    expect(localStorage.getItem(COVERS_KEY)).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /KW 45/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/von dir hinzugefügt/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /KW 45/ })).toBeInTheDocument();
  });

  it('backdrop click cancels the reset', async () => {
    const user = await acceptACover();
    await user.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    const dialog = screen.getByRole('dialog', { name: 'Demo zurücksetzen?' });
    fireEvent.click(dialog);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText(/von dir hinzugefügt/)).toBeInTheDocument();
  });

  it('confirm restores demo absences, drops covers and returns to this week', async () => {
    const user = await acceptACover();
    await user.click(screen.getByRole('button', { name: /Nächste Woche/ }));
    expect(screen.getByRole('heading', { level: 2, name: /KW 45/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    await user.click(screen.getByRole('button', { name: 'Zurücksetzen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/von dir hinzugefügt/)).toBeNull();
    expect(localStorage.getItem(COVERS_KEY)).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /KW 44/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Diese Woche' })).toBeDisabled();
  });
});

describe('settings', () => {
  it('renames a line locally and stores it in localStorage only', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.click(screen.getByText('Einstellungen'));
    const input = screen.getByRole('textbox', { name: 'Linie 2' });
    await user.clear(input);
    await user.type(input, 'Packer West');
    expect(screen.getByRole('heading', { level: 3, name: 'Packer West' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(LINE_NAMES_KEY) ?? '{}')).toMatchObject({
      '2': 'Packer West',
    });
    await user.click(screen.getByRole('button', { name: 'Liniennamen zurücksetzen' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Linie 2' })).toBeInTheDocument();
  });

  it('loads saved names on start and falls back for blank names', () => {
    localStorage.setItem(LINE_NAMES_KEY, JSON.stringify({ '1': 'North', '3': '   ' }));
    render(<App today={TODAY} />);
    const names = within(screen.getByRole('main'))
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(names).toEqual(['North', 'Linie 2', 'Linie 3', 'Linie 4']);
  });
});

describe('StatusBadge', () => {
  it.each([
    ['ok', '✓', 'OK'],
    ['warning', '!', 'Warnung'],
    ['error', '✕', 'Fehler'],
  ] as const)('renders %s with icon and text', (status, icon, label) => {
    render(<StatusBadge status={status} />);
    expect(screen.getByRole('img', { name: `Status ${label}` })).toHaveTextContent(
      `${icon}${label}`,
    );
  });
});

describe('public holidays (fictional plant location)', () => {
  // Thursday 4 June 2026 is Fronleichnam in Nordrhein-Westfalen (the default) but not in Berlin.
  const HOLIDAY_WEEK = '2026-06-01';
  const thursday = () =>
    within(screen.getByRole('group', { name: 'Tag' })).getByRole('button', { name: /^Do\., 04\./ });

  it('marks a mid-week Feiertag as non-working: no cards, no staffing errors', async () => {
    render(<App today={HOLIDAY_WEEK} />);
    expect(screen.getByLabelText(/Standort des fiktiven Werks/)).toHaveValue('NW');
    const holidayChips = screen.getAllByRole('button', {
      name: /Feiertag Fronleichnam, keine Schicht/,
    });
    expect(holidayChips).toHaveLength(3); // Früh, Spät, Nacht
    await userEvent.click(thursday());
    expect(
      screen.getByRole('heading', { level: 2, name: /Feiertag: Fronleichnam/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3, name: 'Linie 1' })).toBeNull();
    // The other days are still planned.
    expect(
      screen.getAllByRole('button', { name: /^Mi\., 03\. Jun.*: (OK|Warnung|Fehler)/ }).length,
    ).toBe(3);
  });

  it('marks the holiday day tab with a Feiertag marker and the holiday name', () => {
    render(<App today={HOLIDAY_WEEK} />);
    const tabs = within(screen.getByRole('group', { name: 'Tag' }));
    const tab = tabs.getByRole('button', { name: /^Do\., 04\..*Feiertag: Fronleichnam$/ });
    expect(tab).toHaveTextContent('Feiertag');
    expect(tabs.getByRole('button', { name: /^Mi\., 03\./ })).not.toHaveTextContent('Feiertag');
  });

  it('shows no Feiertag marker on the day tabs in a week without holidays', () => {
    render(<App today={TODAY} />);
    const tabs = within(screen.getByRole('group', { name: 'Tag' }));
    expect(tabs.queryByText('Feiertag')).toBeNull();
    expect(tabs.getAllByRole('button')).toHaveLength(5);
  });

  it('switching the Bundesland changes which days are holidays and persists the choice', async () => {
    render(<App today={HOLIDAY_WEEK} />);
    expect(screen.getAllByRole('button', { name: /Feiertag Fronleichnam/ })).toHaveLength(3);
    await userEvent.selectOptions(screen.getByLabelText(/Standort des fiktiven Werks/), 'BE');
    expect(screen.queryAllByRole('button', { name: /Feiertag/ })).toHaveLength(0);
    expect(localStorage.getItem('shift-planner-demo.state')).toBe('BE');
    await userEvent.selectOptions(screen.getByLabelText(/Standort des fiktiven Werks/), 'BY');
    expect(screen.getAllByRole('button', { name: /Feiertag Fronleichnam/ })).toHaveLength(3);
  });

  it('shows sources and the as-of date next to the data', () => {
    render(<App today={HOLIDAY_WEEK} />);
    expect(screen.getByText(/Standard: Nordrhein-Westfalen/)).toHaveTextContent(
      /Stand 28\.11\.2026/,
    );
  });

  it('switches to forward rotation, changes the shifts and the note, and remembers it', async () => {
    const user = userEvent.setup();
    const first = render(<App today={TODAY} />);
    const before = chips().map((c) => c.getAttribute('aria-label') ?? c.textContent);
    expect(screen.getByText(/Rückwärtsrotation \(Früh/)).toBeInTheDocument();
    await user.click(screen.getByText('Einstellungen'));
    expect(screen.getByRole('radio', { name: /Rückwärts/ })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Vorwärts/ }));
    expect(JSON.parse(localStorage.getItem(ROTATION_KEY) ?? 'null')).toBe('forward');
    expect(screen.getByText(/Dieser Plan nutzt eine Vorwärtsrotation/)).toBeInTheDocument();
    const after = chips().map((c) => c.getAttribute('aria-label') ?? c.textContent);
    expect(after).not.toEqual(before);
    first.unmount();
    render(<App today={TODAY} />);
    expect(screen.getByText(/Dieser Plan nutzt eine Vorwärtsrotation/)).toBeInTheDocument();
  });
});

describe('backup import and export', () => {
  const people = generateDemoData({ referenceDate: TODAY }).people;
  const file = (text: string) => new File([text], 'sicherung.json', { type: 'application/json' });
  const goodFile = () =>
    file(
      JSON.stringify(
        createBackup({
          referenceDate: TODAY,
          absences: [],
          covers: [],
          lineNames: { ...defaultLineNames(), '1': 'Nord' },
          rotation: 'forward',
        }),
      ),
    );
  const openSettings = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByText('Einstellungen'));
    return screen.getByLabelText('Sicherung einspielen');
  };

  it('downloads the current state as versioned JSON', async () => {
    const user = userEvent.setup();
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blob = b as Blob;
      return 'blob:test';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    render(<App today={TODAY} />);
    await openSettings(user);
    await user.click(screen.getByRole('button', { name: 'Sicherung herunterladen' }));
    expect(click).toHaveBeenCalledOnce();
    const saved = JSON.parse((await blob?.text()) ?? 'null');
    expect(saved).toMatchObject({ app: 'shift-planner-demo', version: 1, referenceDate: TODAY });
    expect(saved.rotation).toBe('backward');
    click.mockRestore();
  });

  it('replaces the plan only after the planner confirms', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.upload(await openSettings(user), goodFile());
    expect(
      await screen.findByRole('dialog', { name: 'Sicherung einspielen?' }),
    ).toBeInTheDocument();
    // Nothing is replaced yet.
    expect(localStorage.getItem(ROTATION_KEY)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Einspielen' }));
    expect(screen.getByRole('heading', { level: 3, name: 'Nord' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(ROTATION_KEY) ?? 'null')).toBe('forward');
    expect(JSON.parse(localStorage.getItem(ABSENCES_KEY) ?? '{}').absences).toEqual([]);
  });

  it('leaves the plan unchanged when the planner cancels', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.upload(await openSettings(user), goodFile());
    await screen.findByRole('dialog', { name: 'Sicherung einspielen?' });
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Linie 1' })).toBeInTheDocument();
    expect(localStorage.getItem(ROTATION_KEY)).toBeNull();
  });

  it('shows an error for a corrupt file and changes nothing', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    await user.upload(await openSettings(user), file('{not json'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/kein gültiges JSON/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Linie 1' })).toBeInTheDocument();
    expect(localStorage.getItem(ROTATION_KEY)).toBeNull();
  });

  it('rejects a backup that names someone who is not in the demo', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    const bad = createBackup({
      referenceDate: TODAY,
      absences: [],
      covers: [{ date: TODAY, shift: 'early', line: '1', role: 'secondary', personId: 'ghost' }],
      lineNames: defaultLineNames(),
      rotation: 'backward',
    });
    expect(people.some((p) => p.id === 'ghost')).toBe(false);
    await user.upload(await openSettings(user), file(JSON.stringify(bad)));
    expect(await screen.findByRole('alert')).toHaveTextContent(/unbekannte Person/);
  });
});
