// @vitest-environment jsdom
/** El slot de stance: se equipa aunque el motor no compute la stance, que queda marcada (#157). */
import { MemoryRouter, Route, Routes } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import { ShellProvider } from '@providers/Shell/shell-context';
import UpgradeView from './UpgradeView';

const catalog = vi.hoisted(() => {
  const mod = (name: string, compat_name: string, type: string) => ({
    domain: 'mod', kind: 'mod', type, name, unique_name: name, compat_name, polarity: 'vazarin', rarity: 'Common',
    stats: { base_drain: -2, rank: 3, level_stats: [{ stats: ['x'] }] },
  });
  return { mod: [mod('Crimson Dervish', 'Swords', 'Stance Mod'), mod('Reach', 'Melee', 'Melee Mod')], arcane: [] };
});

vi.mock('@shared/hooks/data/use-items', () => ({
  useItems: (domain: 'mod' | 'arcane') => ({ data: catalog[domain], isLoading: false }),
}));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({
  useEquippedItems: () => ({ melee: { domain: 'weapon', name: 'Skana', unique_name: 'skana', type: 'Sword' } }),
}));
vi.mock('@providers/Ensemble/use-view-model', () => ({ useViewModel: () => ({ entities: [] }) }));
vi.mock('@providers/Ensemble/view-model-source', () => ({ resolveScene: () => ({ entities: [] }) }));
vi.mock('@providers/Ensemble/mount-support', () => ({ mountSupport: () => 'none', missingEffects: () => [] }));

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

afterEach(() => {
  cleanup();
  ensembleStore.clear();
});

describe('slot de stance', () => {
  it('ofrece la stance, la monta en su slot y los demás mods no computados siguen deshabilitados', async () => {
    ensembleStore.setItem('melee', 'skana');
    render(
      <MemoryRouter initialEntries={['/arsenal/upgrade/melee_weapon']}>
        <ShellProvider>
          <Routes><Route path="/arsenal/upgrade/:category" element={<UpgradeView />} /></Routes>
        </ShellProvider>
      </MemoryRouter>,
    );
    const offers = () => screen.getByRole('region', { name: 'Disponibles' });
    const offer = (name: string) => within(offers()).getByRole('button', { name: new RegExp(`^${name}`) });

    expect(offer('Reach')).toHaveAttribute('aria-disabled', 'true');
    expect(offer('Crimson Dervish')).not.toHaveAttribute('aria-disabled');
    expect(offer('Crimson Dervish')).toHaveTextContent('No implementado');

    await userEvent.click(offer('Crimson Dervish'));
    const mounted = bearerAt(ensembleStore.getState(), 'melee')!.mods ?? {};
    expect(Object.entries(mounted).map(([index, { uniqueName }]) => [index, uniqueName])).toEqual([['102', 'Crimson Dervish']]);
    const slots = screen.getByRole('region', { name: 'Slots' });
    expect(within(slots).getByRole('button', { name: /^Crimson Dervish/ })).toHaveTextContent('No implementado');
  });
});
