// @vitest-environment jsdom
/** The saved Rivens of a weapon in its mod list, and their way to the editor (#200). */
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import { ShellProvider } from '@providers/Shell/shell-context';
import { saveRiven } from '@lib/riven-storage';
import type { SavedRiven } from '@shared/types/riven';
import UpgradeFooter from '@domains/hud/footer/UpgradeFooter';
import { MenuProvider } from '@providers/Menu/menu-context';
import UpgradeView from './UpgradeView';

const catalog = vi.hoisted(() => ({
  mod: [{
    domain: 'mod', kind: 'mod', name: 'Hornet Strike', unique_name: 'hornet', compat_name: 'Pistol', stats: { base_drain: 4, rank: 10, level_stats: [] },
  }, {
    domain: 'mod', kind: 'mod', name: 'Pistol Riven Mod', unique_name: '/Lotus/Upgrades/Mods/Randomized/LotusPistolRandomModRare',
    polarity: 'omni', rarity: 'Rare', stats: { base_drain: 0, rank: 0, level_stats: [] },
  }],
  arcane: [],
}));

vi.mock('@shared/hooks/data/use-items', () => ({
  useItems: (domain: 'mod' | 'arcane') => ({ data: catalog[domain], isLoading: false }),
}));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({
  useEquippedItems: () => ({ secondary: { domain: 'weapon', kind: 'secondary', type: 'Pistol', name: 'Furis', unique_name: 'furis', variant_family: 'Furis' } }),
}));
vi.mock('@providers/Ensemble/use-view-model', () => ({ useViewModel: () => ({ entities: [] }) }));
vi.mock('@providers/Ensemble/view-model-source', () => ({ resolveScene: () => ({ entities: [] }) }));
vi.mock('@providers/Ensemble/mount-support', () => ({ mountSupport: () => 'computed', missingEffects: () => [] }));

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const riven = (id: string, value: number, weapon = 'Furis'): SavedRiven => ({
  id, weapon, polarity: 'madurai', rank: 8,
  traits: [{ trait: 'critical-chance', value, curse: false }, { trait: 'multishot', value: 142, curse: false }],
});

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const open = () => render(
  <MemoryRouter initialEntries={['/arsenal/upgrade/secondary_weapon']}>
    <MenuProvider><ShellProvider>
      <Routes>
        <Route path="/arsenal/upgrade/:category" element={<><UpgradeView /><UpgradeFooter /></>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </ShellProvider></MenuProvider>
  </MemoryRouter>,
);
const offers = () => within(screen.getByRole('region', { name: 'Disponibles' })).getAllByRole('button');
const slots = () => within(screen.getByRole('region', { name: 'Slots' }));
const mounted = () => Object.values(bearerAt(ensembleStore.getState(), 'secondary')!.mods ?? {});

beforeEach(() => {
  saveRiven(riven('a', 180));
  saveRiven(riven('b', 170));
  saveRiven(riven('lex', 170, 'Lex'));
  ensembleStore.setItem('secondary', 'furis');
});
afterEach(() => { cleanup(); ensembleStore.clear(); localStorage.clear(); });

describe('Rivens in Upgrade', () => {
  it('lists those of the weapon family plus the empty one, and mounts one at a time', async () => {
    const user = userEvent.setup();
    open();
    expect(offers().map((b) => b.getAttribute('aria-label')!.split('.')[0]).filter((name) => name.includes('Riven')).sort()).toEqual(['Furis Riven', 'Furis Riven', 'Pistol Riven Mod']);

    await user.click(offers().find((b) => b.textContent?.includes('Furis'))!);
    await user.click(offers().find((b) => b.textContent?.includes('Furis'))!);
    expect(mounted()).toHaveLength(1);
    expect(mounted()[0]).toMatchObject({ level: 8, polarity: 'madurai', rivenId: expect.any(String), rolls: expect.any(Array) });
  });

  it('opens the editor of the mounted Riven', async () => {
    const user = userEvent.setup();
    open();
    await user.click(offers().find((b) => b.textContent?.includes('Furis'))!);
    const id = mounted()[0].rivenId;
    await user.click(slots().getByRole('button', { name: 'Edit Riven' }));
    expect(screen.getByTestId('where').textContent).toBe(`/equipment/rivens/${id}`);
  });

  it('opens the editor from Actions too', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByRole('button', { name: 'Actions' })).toHaveProperty('disabled', true);
    await user.click(offers().find((b) => b.textContent?.includes('Furis'))!);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.queryByRole('button', { name: /^Valence Fusion/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Riven/ }));
    expect(screen.getByTestId('where').textContent).toContain('/equipment/rivens/');
  });

  it('swaps with another mod when dragged onto it', async () => {
    const user = userEvent.setup();
    open();
    await user.click(offers().find((b) => b.textContent?.includes('Furis'))!);
    await user.click(offers().find((b) => b.textContent?.includes('Hornet'))!);
    const place = (name: RegExp) => slots().getByRole('button', { name }).closest('.wf-place')!;
    const target = place(/^Hornet Strike/);
    document.elementFromPoint = () => target;
    fireEvent.pointerDown(place(/^Furis Riven/), { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { clientX: 50, clientY: 50 });
    fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });

    const state = bearerAt(ensembleStore.getState(), 'secondary')!.mods!;
    expect([state[0]?.uniqueName, state[1]?.rivenId !== undefined]).toEqual(['hornet', true]);
  });

  it('takes the saved values of a mounted Riven that changed', () => {
    ensembleStore.setMod('secondary', 0, { uniqueName: catalog.mod[1].unique_name, level: 8, rivenId: 'a', rolls: [], polarity: 'vazarin' });
    open();
    expect(mounted()[0]).toMatchObject({ polarity: 'madurai', rolls: [{ upgrade_type: 'WEAPON_ADD_CRIT_CHANCE', value: 180 }, { upgrade_type: 'WEAPON_ADD_MULTISHOT', value: 142 }] });
  });
});
