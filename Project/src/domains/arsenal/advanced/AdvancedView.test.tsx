// @vitest-environment jsdom
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuildBreakdown } from '@providers/Ensemble/use-build-breakdown';
import AdvancedFooter from '@domains/hud/footer/AdvancedFooter';
import AdvancedView from './AdvancedView';

const PRIMARY = 'squad.0.primary', WARFRAME = 'squad.0.warframe';
const build = vi.hoisted(() => ({ breakdown: {} as unknown, conditionals: [] as boolean[] }));

vi.mock('@providers/Ensemble/use-build-breakdown', () => ({
  useBuildBreakdown: (conditionals: boolean) => { build.conditionals.push(conditionals); return build.breakdown; },
}));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({
  useEquippedItems: () => ({ warframe: { name: 'Saryn Prime' }, primary: { name: 'Kuva Sobek' } }),
}));
vi.mock('./use-source-info', () => ({
  useSourceInfo: (sources: { id: string; uniqueName: string }[]) => new Map(sources.map(({ id, uniqueName }) => [id, { name: uniqueName, lines: ['+x'] }])),
}));

const source = (bearer: 'warframe' | 'primary', slot: number, uniqueName: string, dps: Record<string, number>, landsIn: { entity: string; attribute: string }[]) =>
  ({ id: `squad.0.${bearer}:mod:${slot}`, bearer, kind: 'mod' as const, slot, uniqueName, dps, landsIn });
const breakdown: BuildBreakdown = {
  entities: [
    {
      id: WARFRAME, slot: 'warframe', uniqueName: 'saryn',
      stats: [{ attribute: 'AVATAR_ADD_ABILITY_STRENGTH', base: 100, scaledBy: [], value: 199, terms: [{ bucket: 'mods_add_pct', amount: 99, source: 'squad.0.warframe:mod:0' }] }],
    },
    {
      id: PRIMARY, slot: 'primary', uniqueName: 'sobek', assumedStatusTypes: 2,
      path: { total: 10, averageCrit: 1, averageShot: 33, gun: { burst: 33, sustained: 20, reloadTime: 2, cadence: { shotsPerSecond: 1, chargeTime: 0, wait: "fire-rate" } } },
      stats: [
        { attribute: 'WEAPON_ADD_MULTISHOT', base: 1, scaledBy: [], value: 3.3, terms: [{ bucket: 'mods_add_pct', amount: 230, source: 'squad.0.primary:mod:1' }] },
        { attribute: 'GAMEPLAY_ADD_TOXIN_STATUS_DAMAGE', base: 0, scaledBy: [], value: 45, terms: [{ bucket: 'total_flat', amount: 45, source: 'squad.0.warframe:mod:1' }] },
      ],
    },
  ],
  sources: [
    source('warframe', 0, 'Blind Rage', { [PRIMARY]: 1.4 }, [{ entity: WARFRAME, attribute: 'AVATAR_ADD_ABILITY_STRENGTH' }]),
    source('warframe', 1, 'Emerald', {}, [{ entity: PRIMARY, attribute: 'GAMEPLAY_ADD_TOXIN_STATUS_DAMAGE' }]),
    source('warframe', 2, 'Brief Respite', {}, []),
    source('primary', 0, 'Acid Shells', {}, []),
    source('primary', 1, 'Galvanized Hell', { [PRIMARY]: 3.3 }, [{ entity: PRIMARY, attribute: 'WEAPON_ADD_MULTISHOT' }]),
  ],
};

const Location = () => { const { pathname, search } = useLocation(); return <output>{pathname + search}</output>; };
const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/arsenal/advanced/:category?" element={<><AdvancedView /><AdvancedFooter /><Location /></>} /></Routes>
  </MemoryRouter>,
);
const listed = () => within(screen.getByRole('region', { name: 'Sources' })).getAllByRole('button').map((b) => b.textContent);
const row = (label: RegExp) => screen.getByText(label, { selector: 'dt' }).parentElement!;

beforeEach(() => { build.breakdown = breakdown; build.conditionals = []; });
afterEach(cleanup);

describe('AdvancedView', () => {
  it('un arma: lo que le llega, de mayor a menor aporte y también desde el warframe', () => {
    open('/arsenal/advanced/primary_weapon');
    expect(listed()).toEqual(['Blind Ragex1.4', 'Emerald–', 'Galvanized Hellx3.3', 'Acid Shells–']);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(row(/^multishot$/)).toHaveTextContent('3.3= 1 × (1 + 230%)');
    expect(screen.getByText(/count 2/)).toBeInTheDocument();
  });

  it('el warframe: en qué stat o en qué arma cae cada pieza', () => {
    open('/arsenal/advanced/warframe');
    expect(listed()).toEqual(['Blind Rageability strength', 'EmeraldKuva Sobek', 'Brief Respite–']);
  });

  it('todo el arsenal: todas las piezas y todas las fórmulas', () => {
    open('/arsenal/advanced');
    expect(listed()).toHaveLength(5);
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['Saryn Prime', 'Kuva Sobek']);
  });

  it('señalar una pieza marca sus números', async () => {
    open('/arsenal/advanced/primary_weapon');
    const term = screen.getByRole('button', { name: '230%, Galvanized Hell' });
    await userEvent.hover(screen.getByRole('button', { name: /^Galvanized Hell/ }));
    expect(term).toHaveAttribute('data-same');
    await userEvent.hover(screen.getByRole('button', { name: /^Acid Shells/ }));
    expect(term).not.toHaveAttribute('data-same');
  });

  it('el tooltip de un número dice qué pieza lo pone y cuánto aporta', async () => {
    open('/arsenal/advanced/primary_weapon');
    await userEvent.hover(screen.getByRole('button', { name: '230%, Galvanized Hell' }));
    expect(await screen.findByText('x3.3 DPS')).toBeInTheDocument();
  });

  it('un número de otra pieza lleva a su ficha y conserva las condiciones', async () => {
    open('/arsenal/advanced/primary_weapon?conditionals=off');
    await userEvent.click(screen.getByRole('button', { name: '45%, Emerald' }));
    expect(screen.getByRole('status')).toHaveTextContent('/arsenal/advanced/warframe?conditionals=off');
  });

  it('un número de otra fila la señala', async () => {
    open('/arsenal/advanced/primary_weapon');
    await userEvent.click(within(row(/^average shot$/)).getByRole('button', { name: '3.3' }));
    expect(row(/^multishot$/)).toHaveAttribute('data-here');
  });

  it('Apply conditionals recalcula la build', async () => {
    open('/arsenal/advanced');
    expect(build.conditionals.at(-1)).toBe(true);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Apply conditionals' }));
    expect(build.conditionals.at(-1)).toBe(false);
  });

  it('sin nada en el slot lo dice', () => {
    open('/arsenal/advanced/melee_weapon');
    expect(screen.getByText('Nothing equipped.')).toBeInTheDocument();
  });
});
