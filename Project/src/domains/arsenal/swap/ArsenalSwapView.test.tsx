// @vitest-environment jsdom
import { MemoryRouter, Route, Routes } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import ArsenalSwapView from './ArsenalSwapView';

const catalog = vi.hoisted(() => {
  const attack = (name: string, damage: object) => ({ name, damage, crit_chance: 0.3, crit_mult: 2.6, status_chance: 0.24, speed: 1.17, falloff: null, punch_through: 0 });
  const melee = (name: string, over: object = {}) => ({
    id: name, unique_name: name, name, domain: 'weapon', kind: 'melee', type: 'Melee', mastery_req: 0, tags: [],
    stats: { range: 2.5, attacks: [attack('Normal Attack', { slash: 110.4 }), attack('Spectral Dagger', { slash: 92 })] }, ...over,
  });
  return [
    melee('Balla', { type: 'Zaw Component', kind: 'secondary' }),
    melee('Skana', { mastery_req: 2 }),
    melee('Bo'),
    melee('Okina', { mastery_req: 14 }),
    melee('Lex', { kind: 'secondary', type: 'Pistol' }),
  ];
});

vi.mock('@shared/hooks/data/use-items', () => ({ useItems: () => ({ data: catalog, isLoading: false }) }));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const renderSwap = () =>
  render(
    <MemoryRouter initialEntries={['/arsenal/swap/melee_weapon']}>
      <Routes><Route path="/arsenal/swap/:category" element={<ArsenalSwapView />} /></Routes>
    </MemoryRouter>,
  );
const card = (name: string) => screen.getByRole('button', { name: new RegExp(`${name}$`) });
const names = () => [...document.querySelectorAll('.wf-tile > span')].map((el) => el.textContent);

beforeEach(() => {
  ensembleStore.clear();
  ensembleStore.setItem('melee', 'Skana');
  vi.spyOn(window.history, 'back').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Swap', () => {
  it('ofrece lo del canal, marca lo equipado y deja las piezas al final, apagadas', async () => {
    renderSwap();
    expect(names()).toEqual(['Bo', 'Okina', 'Skana', 'Balla']);
    expect(card('Skana')).toHaveAttribute('aria-current', 'true');
    expect(within(card('Skana')).getByText('Equipped')).toBeInTheDocument();
    expect(card('Okina')).not.toHaveAttribute('aria-current');
    expect(card('Balla')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.hover(card('Balla'));
    expect(await screen.findByText('No implementado')).toBeInTheDocument();
    await userEvent.click(card('Balla'));
    expect(window.history.back).not.toHaveBeenCalled();
  });

  it('un clic equipa y vuelve', async () => {
    renderSwap();
    await userEvent.click(card('Okina'));
    expect(bearerAt(ensembleStore.getState(), 'melee')?.uniqueName).toBe('Okina');
    expect(window.history.back).toHaveBeenCalledOnce();
  });

  it('ordena por rango de maestría y avisa cuando no queda nada', async () => {
    renderSwap();
    await userEvent.click(screen.getByRole('button', { name: 'Orden: Name' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Mastery rank' }));
    expect(names()).toEqual(['Okina', 'Skana', 'Bo', 'Balla']);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'zzz');
    expect(screen.getByRole('status')).toHaveTextContent('No items match');
  });

  it('con el mouse, Tab recorre los ataques en círculo', async () => {
    renderSwap();
    await userEvent.hover(card('Okina'));
    expect(await screen.findByRole('heading', { name: 'Normal Attack' })).toBeInTheDocument();
    await userEvent.tab();
    expect(screen.getByRole('heading', { name: 'Spectral Dagger' })).toBeInTheDocument();
    await userEvent.tab();
    expect(screen.getByRole('heading', { name: 'Normal Attack' })).toBeInTheDocument();
  });

  it('con el foco en la carta, Tab no queda atrapado en los ataques', async () => {
    renderSwap();
    card('Okina').focus();
    await screen.findByRole('heading', { name: 'Normal Attack' });
    await userEvent.tab();
    expect(card('Okina')).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Spectral Dagger' })).toBeInTheDocument();
    await userEvent.tab();
    expect(card('Skana')).toHaveFocus();
  });
});
