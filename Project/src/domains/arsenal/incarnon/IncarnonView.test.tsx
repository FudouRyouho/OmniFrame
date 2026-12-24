// @vitest-environment jsdom
import { MemoryRouter, Route, Routes } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scene } from '@shared/types/scene';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import IncarnonView from './IncarnonView';

const TORID = '/Lotus/Weapons/Torid';
const equipped = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('@shared/hooks/data/use-catalog', () => ({
  useCatalog: () => ({
    torid: {
      weapons: { base: '/Lotus/Weapons/Torid' },
      evolutions: {
        1: { incarnon_form: { name: 'Incarnon Form', stats: [{ label: 'Transforma el arma.' }] } },
        2: {
          fusillade: { name: 'Final Fusillade', stats: [{ label: '+|val1| Damage', base_value: { base: 20 } }] },
          attrition: { name: 'Devouring Attrition', stats: [{ label: 'Sin soporte' }] },
          fury: { name: 'Fury', stats: [{ label: 'On Kill: +5' }] },
        },
      },
    },
  }),
}));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({ useEquippedItems: () => equipped.value }));
vi.mock('@providers/Ensemble/mount-support', () => ({
  mountSupport: (_: string, { perkId }: { perkId: string }) => ({ attrition: 'none', fury: 'conditional' })[perkId] ?? 'full',
}));
// El motor, reducido a lo que la pantalla le pide: el daño según la forma y el perk.
vi.mock('@providers/Ensemble/view-model-source', () => ({
  createViewModelSource: () => () => ({ entities: [] }),
  resolveScene: (scene: Scene) => {
    const weapon = bearerAt(scene, 'primary');
    const value = (weapon?.activeProfile === 'incarnon_form' ? 100 : 10) + (weapon?.evolutionPerks?.[2] === 'fusillade' ? 20 : 0);
    return { entities: [{ channel: 'primary', stats: [{ id: 'WEAPON_ADD_MAGAZINE', value, unit: '' }] }] };
  },
}));

const weapon = () => bearerAt(ensembleStore.getState(), 'primary');
const perk = (name: string) => within(screen.getByRole('region', { name: 'Evolution II' })).getByRole('button', { name });
const table = (name: string) => screen.getByRole('region', { name });
const renderView = (slot = 'primary_weapon') =>
  render(
    <MemoryRouter initialEntries={[`/arsenal/incarnon/${slot}`]}>
      <Routes><Route path="/arsenal/incarnon/:category" element={<IncarnonView />} /></Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  ensembleStore.clear();
  ensembleStore.setItem('primary', TORID);
  equipped.value = { primary: { name: 'Torid', domain: 'weapon', stats: { attacks: [{ name: 'Normal Attack' }, { name: 'Incarnon Form' }] } } };
});
afterEach(cleanup);

describe('Incarnon', () => {
  it('elige un perk y, al volver a elegirlo, lo quita', async () => {
    renderView();
    await userEvent.click(perk('Final Fusillade'));
    expect(weapon()?.evolutionPerks).toEqual({ 2: 'fusillade' });
    expect(perk('Final Fusillade')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Evolution II: Final Fusillade' })).toBeInTheDocument();
    await userEvent.click(perk('Final Fusillade'));
    expect(weapon()?.evolutionPerks?.[2]).toBeUndefined();
  });

  it('al señalar un perk muestra cómo quedarían las dos formas, sin cambiar la build', async () => {
    renderView();
    expect(table('Base stats')).toHaveTextContent(/10$/);
    await userEvent.hover(perk('Final Fusillade'));
    expect(table('Base stats')).toHaveTextContent(/1030$/);
    expect(table('Incarnon Form')).toHaveTextContent(/100120$/);
    expect(await screen.findByText('+20 Damage')).toBeInTheDocument();
    expect(weapon()?.evolutionPerks).toBeUndefined();
    await userEvent.unhover(perk('Final Fusillade'));
    expect(table('Base stats')).toHaveTextContent(/10$/);
  });

  it('un perk sin soporte está apagado y lo dice; uno condicional avisa', async () => {
    renderView();
    await userEvent.hover(perk('Devouring Attrition'));
    expect(await screen.findByText('No implementado')).toBeInTheDocument();
    expect(perk('Devouring Attrition')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(perk('Devouring Attrition'));
    expect(weapon()?.evolutionPerks).toBeUndefined();
    await userEvent.hover(perk('Fury'));
    expect(await screen.findByText(/^Condicional/)).toBeInTheDocument();
  });

  it('la primera evolución viene siempre activa', async () => {
    renderView();
    await userEvent.click(screen.getByRole('button', { name: 'Evolution I: Incarnon Form' }));
    const form = within(screen.getByRole('region', { name: 'Evolution I' })).getByRole('button');
    expect(form).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(form);
    expect(weapon()?.evolutionPerks).toBeUndefined();
  });

  it('elige qué forma usa el Arsenal', async () => {
    renderView();
    const form = screen.getByRole('button', { name: 'Incarnon Form', pressed: false });
    await userEvent.click(form);
    expect(weapon()?.activeProfile).toBe('incarnon_form');
    expect(form).toHaveAttribute('aria-pressed', 'true');
  });

  it('un arma sin ataque Incarnon propio muestra una sola tabla', () => {
    equipped.value = { primary: { name: 'Torid', domain: 'weapon', stats: { attacks: [{ name: 'Normal Attack' }] } } };
    renderView();
    expect(screen.queryByRole('region', { name: 'Incarnon Form' })).toBeNull();
    expect(table('Base stats')).toHaveTextContent(/10$/);
  });

  it('dice por qué no hay nada que mostrar', () => {
    renderView('melee_weapon');
    expect(screen.getByText('No hay ningún arma equipada en este slot')).toBeInTheDocument();
  });
});
