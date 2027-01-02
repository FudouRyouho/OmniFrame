// @vitest-environment jsdom
/** From an empty Riven to a saved one, and back to the list (#200). */
import { MemoryRouter, Route, Routes } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadRivens } from '@lib/riven-storage';
import RivenEditorView from './RivenEditorView';
import RivenListView from './RivenListView';

const catalog = vi.hoisted(() => ({
  weapon: [{ name: 'Furis', kind: 'secondary', type: 'Pistol', variant_family: 'Furis', unique_name: '/Furis' }],
  mod: [{
    domain: 'mod', name: 'Pistol Riven Mod', unique_name: '/Lotus/Upgrades/Mods/Randomized/LotusPistolRandomModRare', polarity: 'omni',
    stats: { base_drain: 0, rank: 0, level_stats: [] },
  }],
}));

vi.mock('@shared/hooks/data/use-items', () => ({ useItems: (source: string | string[]) => ({ data: catalog[source === 'mod' ? 'mod' : 'weapon'], isLoading: false }) }));
vi.mock('@providers/Ensemble/EnsembleProvider', () => ({ useEnsemble: () => ({}), useEnsembleActions: () => ({ setMod }) }));
const setMod = vi.hoisted(() => vi.fn());
vi.mock('@providers/Ensemble/use-equipped-items', () => ({ useEquippedItems: () => ({}) }));
vi.mock('@core/intention/ensemble-store', () => ({ EnsembleStore: class { setItem() {} getState() { return { squad: [{ kind: 'onfoot' }], hostile: [] }; } } }));
vi.mock('@providers/Ensemble/view-model-source', () => ({ resolveScene: () => ({ entities: [] }) }));

vi.mock('@providers/Ensemble/riven-best-stats', () => ({
  bestRivenStats: () => ({
    baseline: 100,
    results: [{
      output: 250, negatives: ['zoom', 'status-chance'], ties: [['damage', 'multishot']],
      riven: { id: '', weapon: 'Furis', polarity: 'madurai', rank: 8, traits: [
        { trait: 'damage', value: 250, curse: false }, { trait: 'multishot', value: 130, curse: false },
      ] },
    }],
  }),
}));

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
afterEach(() => { cleanup(); localStorage.clear(); });

const open = (path: string | object) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/equipment/rivens" element={<RivenListView />} />
      <Route path="/equipment/rivens/:id" element={<RivenEditorView />} />
    </Routes>
  </MemoryRouter>,
);
const button = (name: string) => screen.getByRole('button', { name });
const line = (name: string) => screen.getByRole('combobox', { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>('spinbutton', { name: `${name} value` });

describe('Riven editor', () => {
  it('starts with four blocked lines and saves once two positives are inside their range', async () => {
    const user = userEvent.setup();
    open('/equipment/rivens/new?weapon=Furis');
    expect(screen.getAllByRole('spinbutton').every((input) => (input as HTMLInputElement).disabled)).toBe(true);
    expect(button('Save')).toHaveProperty('disabled', true);

    await user.selectOptions(line('Positive stat 1'), 'critical-chance');
    await user.selectOptions(line('Positive stat 2'), 'multishot');
    expect(field('Positive stat 1').value).toBe('160.4');

    await user.clear(field('Positive stat 1'));
    await user.type(field('Positive stat 1'), '9999');
    expect(screen.getByRole('status').textContent).toBe('A value is out of its range.');
    expect(button('Save')).toHaveProperty('disabled', true);

    await user.clear(field('Positive stat 1'));
    await user.type(field('Positive stat 1'), '180');
    await user.click(button('Save'));

    expect(loadRivens()).toMatchObject([{ weapon: 'Furis', rank: 8, traits: [{ trait: 'critical-chance', value: 180 }, { trait: 'multishot' }] }]);
    expect(button('Save')).toHaveProperty('disabled', true);
  });

  it('loads a best result into the form without saving it, and undoes it', async () => {
    const user = userEvent.setup();
    open('/equipment/rivens/new?weapon=Furis');
    await user.selectOptions(line('Positive stat 1'), 'critical-chance');
    await user.click(button('Best stats'));
    await user.click(await screen.findByRole('button', { name: /^\+150%/ }));
    expect([line('Positive stat 1'), line('Positive stat 2')].map((s) => (s as HTMLSelectElement).value)).toEqual(['damage', 'multishot']);
    expect(loadRivens()).toEqual([]);

    await user.click(button('Undo'));
    expect((line('Positive stat 1') as HTMLSelectElement).value).toBe('critical-chance');
    expect((line('Positive stat 2') as HTMLSelectElement).value).toBe('');
  });

  it('links the slot it was opened from when the new Riven is first saved', async () => {
    const user = userEvent.setup();
    open({ pathname: '/equipment/rivens/new', search: '?weapon=Furis', state: { mount: { channel: 'secondary', index: 3 } } });
    await user.selectOptions(line('Positive stat 1'), 'critical-chance');
    await user.selectOptions(line('Positive stat 2'), 'multishot');
    await user.click(button('Save'));
    expect(setMod).toHaveBeenCalledWith('secondary', 3, expect.objectContaining({ rivenId: loadRivens()[0].id, level: 8 }));
  });

  it('lists a saved Riven and deletes it after a second click', async () => {
    const user = userEvent.setup();
    localStorage.setItem('omniframe.rivens.v1', JSON.stringify([
      { id: 'a', weapon: 'Furis', polarity: 'madurai', rank: 8, traits: [{ trait: 'multishot', value: 142, curse: false }] },
    ]));
    open('/equipment/rivens');
    const card = screen.getByRole('article', { name: 'Furis Riven' });
    await user.click(within(card).getByRole('button', { name: 'Delete' }));
    await user.click(within(card).getByRole('button', { name: 'Confirm delete' }));
    expect(loadRivens()).toEqual([]);
    expect(screen.getByText('No Rivens saved yet.')).toBeTruthy();
  });
});
