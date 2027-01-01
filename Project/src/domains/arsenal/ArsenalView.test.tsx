// @vitest-environment jsdom
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ArsenalView from './ArsenalView';

const TORID = '/Lotus/Weapons/Torid';
const setAbilities = vi.hoisted(() => vi.fn());
const build = vi.hoisted(() => ({
  equipped: {} as Record<string, unknown>,
  entities: [] as { channel: string; stats: unknown[] }[],
  scene: {} as Record<string, unknown>,
}));

vi.mock('@providers/Ensemble/use-equipped-items', () => ({ useEquippedItems: () => build.equipped }));
vi.mock('@providers/Ensemble/use-view-model', () => ({ useViewModel: () => ({ entities: build.entities }) }));
vi.mock('@providers/Ensemble/EnsembleProvider', () => ({ useEnsemble: () => build.scene, useEnsembleActions: () => ({ setAbilities }) }));
vi.mock('@shared/types/scene-compose', () => ({
  bearerAt: (scene: Record<string, unknown>, channel: string) => scene[channel],
}));
vi.mock('@shared/hooks/data/use-catalog', () => ({
  useCatalog: (key: string) =>
    key === 'archon-shards'
      ? {}
      : {
          torid: {
            weapons: { base: TORID, prime: `${TORID}Prime` },
            evolutions: {
              1: { incarnon_form: { name: 'Incarnon Form', stats: [{ label: 'Transforma el arma.' }] } },
              2: { perk: { name: 'Final Fusillade', stats: [{ label: '+|val1| Damage', base_value: { base: 20, prime: 9 } }] } },
            },
          },
        },
}));

const Location = () => <output>{useLocation().pathname}</output>;
const renderArsenal = () =>
  render(
    <MemoryRouter initialEntries={['/arsenal']}>
      <Routes><Route path="*" element={<><ArsenalView /><Location /></>} /></Routes>
    </MemoryRouter>,
  );
const select = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const actions = () => within(screen.getByRole('group', { name: /^Acciones de/ })).getAllByRole('button');

beforeEach(() => {
  build.equipped = {
    warframe: {
      name: 'Valkyr Prime', description: 'A proud fighter.', domain: 'warframe',
      passive_description: 'Up to |PERCENT|%.', abilities: [{ unique_name: '/Lotus/Powersuits/Berserker/Abilities/Warcry', name: 'Warcry', description: 'Bolsters <ENERGY>Armor.' }],
    },
    primary: { name: 'Torid', description: 'Toxin launcher.', domain: 'weapon' },
  };
  build.entities = [{
    channel: 'warframe',
    stats: [
      { id: 'AVATAR_ADD_HEALTH_MAX', value: 650, unit: '' },
      { id: 'AVATAR_ADD_ABILITY_RANGE', value: 134, unit: '%' },
    ],
  }];
  build.scene = { warframe: { uniqueName: 'valkyr' }, primary: { uniqueName: TORID, evolutionPerks: { 2: 'perk' } } };
});

afterEach(async () => {
  await select('Loadout');
  cleanup();
});

describe('Arsenal', () => {
  it('muestra el ítem elegido con las stats que resolvió el motor', () => {
    renderArsenal();
    const panel = screen.getByRole('complementary', { name: 'Valkyr Prime' });
    expect(panel).toHaveTextContent('A proud fighter.');
    expect(panel).toHaveTextContent('health650');
    expect(within(panel).getByRole('heading', { name: 'Ability' }).parentElement).toHaveTextContent('range134.0%');
  });

  it('lo que falta implementar está apagado y dice por qué', async () => {
    renderArsenal();
    expect(actions().map((b) => [b.textContent, b.hasAttribute('disabled')])).toEqual([
      ['Swap', false], ['Upgrade', false], ['Abilities', true],
    ]);
    await select(/^Focus/);
    expect(actions()[0]).toBeDisabled();
    expect(screen.getByRole('complementary', { name: 'Focus' })).toHaveTextContent('No implementado');
  });

  it('un slot vacío deja elegir ítem, pero no mejorarlo', async () => {
    renderArsenal();
    await select(/^Melee/);
    const [swap, upgrade] = actions();
    expect(swap).toBeEnabled();
    expect(upgrade).toBeDisabled();
  });

  it('activar una habilidad manda su posición', async () => {
    renderArsenal();
    await select('Warcry');
    expect(setAbilities).toHaveBeenLastCalledWith([{ uniqueName: expect.stringMatching(/Warcry/), slot: 0 }]);
  });

  it('el arma de compañero necesita un compañero', async () => {
    renderArsenal();
    await select('Companion');
    await select(/^Companion Weapon/);
    expect(actions()[0]).toBeDisabled();
  });

  it('las acciones llevan a la pantalla de su slot, y al volver sigue elegido', async () => {
    renderArsenal();
    await select(/^Torid/);
    await userEvent.click(actions()[1]);
    expect(screen.getByRole('status')).toHaveTextContent('/arsenal/upgrade/primary_weapon');
    cleanup();
    renderArsenal();
    expect(screen.getByRole('complementary', { name: 'Torid' })).toBeInTheDocument();
  });

  it('las evoluciones muestran el valor de esta arma y abren Incarnon', async () => {
    renderArsenal();
    await select(/^Torid/);
    const perk = screen.getByRole('button', { name: 'Evolution II: Final Fusillade' });
    await userEvent.hover(perk);
    expect(await screen.findByText('+20 Damage')).toBeInTheDocument();
    await userEvent.click(perk);
    expect(screen.getByRole('status')).toHaveTextContent('/arsenal/incarnon/primary_weapon');
  });

  it('una pasiva con valores sin resolver no muestra los huecos', async () => {
    renderArsenal();
    await userEvent.hover(screen.getByLabelText('Passive'));
    expect(await screen.findByText('No implementado', { selector: '.wf-tip *' })).toBeInTheDocument();
    await userEvent.hover(screen.getByLabelText('Warcry'));
    expect(await screen.findByText('Bolsters Armor.')).toBeInTheDocument();
  });
});
