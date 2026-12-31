// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import ShardsFooter from '@domains/hud/footer/ShardsFooter';
import ArchonShardSelectionView from './ArchonShardSelectionView';

const catalog = vi.hoisted(() => ({
  crimson: {
    name: 'Crimson Archon Shard', image_name: 'CrimsonArchonShard.png',
    stats: [{ id: 'strength', label: '+|val1|% Ability Strength', value: [10, 15] }, { id: 'duration', label: '+|val1|% Ability Duration', value: [10, 15] }],
  },
  amber: { name: 'Amber Archon Shard', image_name: 'AmberArchonShard.png', stats: [{ id: 'spawn', label: '+|val1|% Energy on Spawn', value: [30, 45] }] },
}));
vi.mock('@shared/hooks/data/use-catalog', () => ({ useCatalog: () => catalog }));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({ useEquippedItems: () => ({}) }));
vi.mock('@providers/Ensemble/use-view-model', () => ({
  useViewModel: () => ({ entities: [{ channel: 'warframe', stats: [{ id: 'AVATAR_ADD_HEALTH_MAX', value: 300, unit: '' }] }] }),
}));
vi.mock('@providers/Ensemble/mount-support', () => ({
  mountSupport: (_: string, { shard }: { shard: { effectId: string } }) => (shard.effectId === 'spawn' ? 'none' : 'full'),
}));

const socket = (index: number) => screen.getByRole('button', { name: new RegExp(`^Slot ${index}:`) });
const effects = () => within(screen.getByRole('region', { name: 'Efectos' })).getAllByRole('button');
const effect = (name: string) => within(screen.getByRole('region', { name: 'Efectos' })).getByRole('button', { name });
const shards = () => (bearerAt(ensembleStore.getState(), 'warframe')?.shards ?? []).map((s) => `${s.effectId}${s.isTauforged ? '*' : ''}`);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  ensembleStore.clear();
  ensembleStore.setItem('warframe', 'volt');
  render(<><ArchonShardSelectionView /><ShardsFooter /></>);
});
afterEach(cleanup);

describe('Archon Shards', () => {
  it('equipa un efecto normal o Tauforged y se queda en la pantalla', async () => {
    await userEvent.click(effect('+10% Ability Strength'));
    expect(shards()).toEqual(['strength']);
    expect(socket(1)).toHaveTextContent('+10% Ability Strength');
    expect(effect('+10% Ability Strength')).toHaveAttribute('aria-pressed', 'true');
    await press('Tauforged Crimson Archon Shard');
    expect(effects().map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
    await userEvent.click(effect('+15% Ability Duration'));
    expect(shards()).toEqual(['duration*']);
  });

  it('en un slot vacío va al primero libre, y la selección lo sigue', async () => {
    await userEvent.click(socket(4));
    await userEvent.click(effect('+10% Ability Strength'));
    expect(shards()).toEqual(['strength']);
    expect(socket(1)).toHaveAttribute('aria-pressed', 'true');
    expect(socket(4)).toHaveAttribute('aria-pressed', 'false');
  });

  it('un slot ocupado muestra su tipo; se quita con clic derecho o Suprimir', async () => {
    await userEvent.click(effect('+10% Ability Strength'));
    await userEvent.click(socket(2));
    await press('Tauforged Crimson Archon Shard');
    await userEvent.click(effect('+15% Ability Duration'));
    await userEvent.click(socket(1));
    expect(effect('+10% Ability Strength')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.contextMenu(socket(1));
    expect(shards()).toEqual(['duration*']);
    fireEvent.keyDown(socket(1), { key: 'Delete' });
    expect(shards()).toEqual([]);
  });

  it('lo que el motor no computa se marca y se puede equipar igual', async () => {
    await press('Amber Archon Shard');
    const spawn = effect('+30% Energy on Spawn');
    expect(spawn).toBeEnabled();
    expect(spawn).toHaveAttribute('aria-description', 'No implementado');
    await userEvent.click(spawn);
    expect(shards()).toEqual(['spawn']);
    expect(socket(1)).toHaveAttribute('aria-description', 'No implementado');
  });

  it('lo que sí computa no lleva marca; Helminth sigue apagado', async () => {
    expect(effect('+10% Ability Strength')).not.toHaveAttribute('aria-description');
    expect(screen.getByRole('button', { name: 'Helminth' })).toBeDisabled();
  });

  it('Remove all quita todos', async () => {
    expect(screen.getByRole('button', { name: 'Remove all' })).toBeDisabled();
    await userEvent.click(effect('+10% Ability Strength'));
    await userEvent.click(socket(2));
    await userEvent.click(effect('+10% Ability Duration'));
    expect(shards()).toEqual(['strength', 'duration']);
    await press('Remove all');
    expect(shards()).toEqual([]);
  });
});
