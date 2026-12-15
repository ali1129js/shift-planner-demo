// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';
import App from './App';

const TODAY = '2026-10-26'; // Monday, week 44

// jsdom has no layout, so colour contrast cannot be judged here; it stays with the token tests.
// Every other rule of these tags runs, and no rule is switched off to make the test pass.
const OPTIONS: axe.RunOptions = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] },
  rules: { 'color-contrast': { enabled: false } },
};

async function violations(): Promise<string[]> {
  const results = await axe.run(document.body, OPTIONS);
  return results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
}

beforeEach(() => localStorage.clear());

describe('axe: week view and absence editor (PLN-11)', () => {
  it('finds no violations in the week view', async () => {
    render(<App today={TODAY} />);
    expect(await violations()).toEqual([]);
  });

  it('finds no violations with the absence editor showing its errors', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    const form = screen.getByRole('region', { name: 'Abwesenheiten' });
    await user.click(within(form).getByRole('button', { name: 'Abwesenheit hinzufügen' }));
    expect(form.querySelectorAll('[aria-invalid="true"]').length).toBeGreaterThan(0);
    expect(await violations()).toEqual([]);
  });

  it('finds no violations after an absence was added', async () => {
    const user = userEvent.setup();
    render(<App today={TODAY} />);
    const form = screen.getByRole('region', { name: 'Abwesenheiten' });
    const person = within(form).getByLabelText('Person') as HTMLSelectElement;
    const first = [...person.options].find((o) => o.value !== '');
    if (!first) throw new Error('fixture: no person to choose');
    await user.selectOptions(person, first.value);
    await user.click(within(form).getByRole('button', { name: 'Abwesenheit hinzufügen' }));
    expect(await violations()).toEqual([]);
  });
});
