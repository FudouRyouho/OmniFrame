// @vitest-environment jsdom
import { MemoryRouter, Route, Routes } from 'react-router';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import { ShellProvider } from '@providers/Shell/shell-context';
import UpgradeFooter from '@domains/hud/footer/UpgradeFooter';
import UpgradeView from './UpgradeView';

const catalog = vi.hoisted(() => {
  const mod = (name: string, over: object = {}, effect = `+10% ${name}`) => ({
    domain: 'mod', kind: 'mod', name, unique_name: name, compat_name: 'WARFRAME', polarity: 'vazarin', rarity: 'Common',
    stats: { base_drain: 2, rank: 5, level_stats: [{ stats: [effect] }] }, ...over,
  });
  const arcane = (name: string, effect: string, rarity = 'Rare') => ({
    domain: 'arcane', kind: 'arcane', name, unique_name: name, compat_name: 'warframe', rarity, max_rank: 5,
    level_stats: [{ stats: [effect] }],
  });
  return {
    mod: [
      mod('Vitality'),
      mod('Redirection', { stats: { base_drain: 4, rank: 5, level_stats: [{ stats: ['+10% Shield'] }] } }),
      mod('Rush', { is_exilus: true, polarity: 'naramon' }),
      mod('Growing Power', { compat_name: 'AURA', polarity: 'madurai', stats: { base_drain: -2, rank: 5, level_stats: [{ stats: ['x'] }] } }),
      mod('Seeking Shuriken', {}, 'Shuriken Augment: seeks.'),
      mod('Unknown', { stats: { base_drain: 9, rank: 9, level_stats: [{ stats: ['x'] }] } }),
      mod('Serration', { compat_name: 'Rifle' }),
    ],
    arcane: [arcane('Arcane Grace', 'On Hit:\n+6% Health Regeneration/s'), arcane('Arcane Velocity', '+120% Fire Rate', 'Legendary')],
  };
});

vi.mock('@shared/hooks/data/use-items', () => ({
  useItems: (domain: 'mod' | 'arcane') => ({ data: catalog[domain], isLoading: false }),
}));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({
  useEquippedItems: () => ({ warframe: { domain: 'warframe', name: 'Ash', unique_name: 'ash', aura: 'madurai', abilities: [] } }),
}));
const entitiesWith = (value: number) => ({ entities: [{ channel: 'warframe', stats: [{ id: 'AVATAR_ADD_HEALTH_MAX', value, unit: '' }] }] });
vi.mock('@providers/Ensemble/use-view-model', () => ({ useViewModel: () => entitiesWith(300) }));
vi.mock('@providers/Ensemble/view-model-source', () => ({ resolveScene: () => entitiesWith(600) }));
vi.mock('@providers/Ensemble/mount-support', () => ({
  mountSupport: (_: string, { uniqueName }: { uniqueName: string }) => (uniqueName === 'Unknown' ? 'none' : 'full'),
  missingEffects: (_: string, { uniqueName }: { uniqueName: string }) => (uniqueName === 'Rush' ? ['+30% Sprint Speed'] : []),
}));

vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const offers = () => screen.getByRole('region', { name: 'Disponibles' });
const offered = () => within(offers()).getAllByRole('button').map((b) => b.getAttribute('aria-label')!.split('.')[0]);
const offer = (name: string) => within(offers()).getByRole('button', { name: new RegExp(`^${name}`) });
const slot = (name: string) => within(screen.getByRole('region', { name: 'Slots' })).getByRole('button', { name: new RegExp(`^${name}`) });
const mods = () => Object.fromEntries(Object.entries(bearerAt(ensembleStore.getState(), 'warframe')!.mods ?? {}).map(([i, m]) => [i, m.uniqueName]));
const place = (button: HTMLElement) => button.closest('.wf-place')!;
/** El gesto completo del navegador, con el clic que emite al soltar sobre el origen. */
const drag = (from: Element, to: Element) => {
  document.elementFromPoint = () => to;
  fireEvent.pointerDown(from, { button: 0, clientX: 0, clientY: 0 });
  fireEvent.pointerMove(window, { clientX: 50, clientY: 50 });
  fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
  fireEvent.click(from);
};

beforeEach(() => {
  ensembleStore.setItem('warframe', 'ash');
  render(
    <MemoryRouter initialEntries={['/arsenal/upgrade/warframe']}>
      <ShellProvider>
        <Routes><Route path="/arsenal/upgrade/:category" element={<><UpgradeView /><UpgradeFooter /></>} /></Routes>
      </ShellProvider>
    </MemoryRouter>,
  );
});
afterEach(() => {
  cleanup();
  ensembleStore.clear();
});

describe('Upgrade', () => {
  it('ofrece lo que acepta el ítem, por costo y con lo no implementado al final', () => {
    expect(offered()).toEqual(['Redirection', 'Growing Power', 'Rush', 'Seeking Shuriken', 'Vitality', 'Unknown']);
    expect(offer('Unknown')).toHaveAttribute('aria-disabled', 'true');
  });

  it('un mod a medias se marca como parcial y dice qué falta', () => {
    expect(offer('Rush')).toHaveAttribute('aria-label', 'Rush. Parcial: no computa +30% Sprint Speed');
    expect(offer('Rush')).toHaveTextContent('Parcial');
    expect(offer('Rush')).not.toHaveAttribute('aria-disabled');
    expect(offer('Vitality')).not.toHaveTextContent('Parcial');
  });

  it('un clic monta cada mod en el primer slot que le corresponde y lo saca de la lista', async () => {
    for (const name of ['Vitality', 'Growing Power', 'Rush']) await userEvent.click(offer(name));
    expect(mods()).toEqual({ 0: 'Vitality', 100: 'Growing Power', 101: 'Rush' });
    expect(offered()).toEqual(['Redirection', 'Seeking Shuriken', 'Unknown']);
    expect(slot('Growing Power')).toHaveTextContent('^14');
  });

  it('el slot elegido limita la lista y recibe el mod aunque esté ocupado', async () => {
    await userEvent.click(offer('Vitality'));
    await userEvent.click(slot('Vitality'));
    await userEvent.click(offer('Redirection'));
    expect(mods()).toEqual({ 0: 'Redirection' });
    await userEvent.click(slot('Exilus'));
    expect(offered()).toEqual(['Rush']);
  });

  it('se quita con clic derecho o con Suprimir, y el foco queda en el slot', async () => {
    await userEvent.click(offer('Vitality'));
    fireEvent.contextMenu(slot('Vitality'));
    expect(mods()).toEqual({});
    await userEvent.click(offer('Vitality'));
    slot('Vitality').focus();
    await userEvent.keyboard('{Delete}');
    expect(mods()).toEqual({});
    await waitFor(() => expect(slot('Mod 1')).toHaveFocus());
  });

  it('se arrastra de la lista a un slot, entre slots y de vuelta a la lista', async () => {
    drag(offer('Vitality'), place(slot('Mod 3')));
    drag(offer('Redirection'), place(slot('Mod 4')));
    expect(mods()).toEqual({ 2: 'Vitality', 3: 'Redirection' });
    drag(place(slot('Vitality')), place(slot('Redirection')));
    expect(mods()).toEqual({ 2: 'Redirection', 3: 'Vitality' });
    drag(place(slot('Vitality')), offers());
    expect(mods()).toEqual({ 2: 'Redirection' });
  });

  it('un slot no recibe lo que no acepta, y Escape cancela', () => {
    drag(offer('Vitality'), place(slot('Exilus')));
    expect(mods()).toEqual({});
    expect(screen.getByRole('status')).toHaveTextContent('Vitality no entra en ese slot');
    fireEvent.pointerDown(offer('Vitality'), { button: 0, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { clientX: 50, clientY: 50 });
    expect(place(slot('Mod 1'))).toHaveAttribute('data-drop', 'yes');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerUp(window, { clientX: 50, clientY: 50 });
    expect(mods()).toEqual({});
    expect(document.querySelector('.wf-ghost')).toBeNull();
  });

  it('al señalar un mod muestra cómo quedarían las stats', async () => {
    const stats = screen.getByRole('region', { name: 'Stats' });
    expect(stats).toHaveTextContent('health300');
    await userEvent.hover(offer('Vitality'));
    expect(stats).toHaveTextContent('health300600');
    await userEvent.unhover(offer('Vitality'));
    expect(stats).not.toHaveTextContent('600');
  });

  it('filtra por tipo y polaridad, y sólo ofrece filtros con resultados', async () => {
    const filters = screen.getByRole('group', { name: 'Filtros' });
    expect(within(filters).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'All', 'Aura', 'Augment', 'Exilus', 'madurai', 'vazarin', 'naramon',
    ]);
    await userEvent.click(within(filters).getByRole('button', { name: 'Augment' }));
    expect(offered()).toEqual(['Seeking Shuriken']);
    await userEvent.click(within(filters).getByRole('button', { name: 'naramon' }));
    expect(offered()).toEqual(['Rush']);
  });

  it('un slot de arcano ofrece arcanos', async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Arcane 2' }));
    await userEvent.click(offer('Arcane Grace'));
    expect(bearerAt(ensembleStore.getState(), 'warframe')!.arcanes).toEqual({ 1: { uniqueName: 'Arcane Grace', rank: 5 } });
  });

  it('los arcanos tienen sus filtros y sus órdenes, y cada lista recuerda los suyos', async () => {
    const pressed = () => screen.getAllByRole('button', { pressed: true }).map((b) => b.getAttribute('aria-label')).filter((label) => label !== 'Arcane 1');
    const labels = () => within(screen.getByRole('group', { name: 'Filtros' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    await userEvent.click(screen.getByRole('button', { name: 'Augment' }));
    await userEvent.click(screen.getByRole('button', { name: 'Arcane 1' }));
    expect(labels()).toEqual(['All', 'Health', 'Weapon Stats']);
    expect(offered()).toEqual(['Arcane Grace', 'Arcane Velocity']);
    await userEvent.click(screen.getByRole('button', { name: 'Orden: Name' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Name', 'Rarity']);
    await userEvent.click(screen.getByRole('option', { name: 'Rarity' }));
    expect(offered()).toEqual(['Arcane Velocity', 'Arcane Grace']);
    await userEvent.click(screen.getByRole('button', { name: 'Health' }));
    expect(offered()).toEqual(['Arcane Grace']);
    await userEvent.click(screen.getByRole('button', { name: 'Arcane 1' }));
    expect(pressed()).toEqual(['Augment']);
    expect(screen.getByRole('button', { name: 'Orden: Drain' })).toBeInTheDocument();
  });

  it('la búsqueda también lee el efecto, y `|` busca cualquiera de los dos', async () => {
    const search = screen.getByRole('searchbox', { name: 'Buscar' });
    await userEvent.type(search, 'shield');
    expect(offered()).toEqual(['Redirection']);
    await userEvent.clear(search);
    await userEvent.type(search, 'shield|seeks');
    expect(offered()).toEqual(['Redirection', 'Seeking Shuriken']);
  });

  it('un clic en una stat busca los mods que la tocan, y otro la suelta', async () => {
    const health = within(screen.getByRole('region', { name: 'Stats' })).getByRole('button', { name: 'health' });
    await userEvent.click(health);
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('Health');
    await userEvent.click(health);
    expect(screen.getByRole('searchbox', { name: 'Buscar' })).toHaveValue('');
  });

  it('«Remove all» vacía la build y lo pendiente está apagado', async () => {
    const removeAll = screen.getByRole('button', { name: 'Remove all' });
    expect(removeAll).toBeDisabled();
    await userEvent.click(offer('Vitality'));
    await userEvent.click(removeAll);
    expect(mods()).toEqual({});
    for (const name of ['Config B', 'Rank bonuses', 'Actions', 'Mods']) expect(screen.getByRole('button', { name })).toBeDisabled();
  });
});
