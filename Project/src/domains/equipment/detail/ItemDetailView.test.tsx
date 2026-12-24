// @vitest-environment jsdom
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ItemDetailView from './ItemDetailView';

const catalog = vi.hoisted(() => {
  const weapon = (name: string, impact: number) => ({
    unique_name: `/${name}`, name, domain: 'weapon', kind: 'primary', category: 'Primary', type: 'Rifle', description: `The ${name}.`,
    mastery_req: 7, tradable: true, polarities: ['madurai'],
    stats: { magazine_size: 60, attacks: [{ name: 'Normal Attack', speed: 6, crit_chance: 0.1, crit_mult: 2, status_chance: 0.2, damage: { impact } }] },
  });
  return {
    weapon: [weapon('Tetra', 45.999996), weapon('Tetra Prime', 60)],
    warframe: [{
      unique_name: '/Valkyr', name: 'Valkyr', domain: 'warframe', kind: 'warframe', aura: 'madurai', stats: { health: 270 }, passive_description: '',
      abilities: [
        { name: 'Rip Line', description: 'Hurls a hook.', stats: { groups: [{ stats: [{ label: 'Range: |val1|m', base_value: 75 }] }] } },
        { name: 'Warcry', description: 'A rallying cry.', stats: { groups: [] } },
      ],
    }],
    mod: [{ unique_name: '/kr', name: 'Kinetic Ricochet', domain: 'mod', kind: 'mod', compat_name: 'Tetra', stats: { rank: 3, level_stats: [] } }],
  };
});
const itemsOf = (source: string) => catalog[source as keyof typeof catalog] as { name: string; unique_name: string }[];
vi.mock('@shared/hooks/data/use-items', () => ({ useItems: (source: string) => ({ data: itemsOf(source) }) }));
vi.mock('@shared/data/DataRegistry', () => ({
  Registry: {
    getItemById: async (domain: string, id: string) =>
      itemsOf(domain).find((item) => item.unique_name === id || item.name.toLowerCase().replace(' ', '-') === id),
    getByDomain: async (domain: string) => itemsOf(domain),
  },
}));

const Location = () => <output>{useLocation().pathname}</output>;
const renderDetail = (path: string, domain: 'weapon' | 'warframe') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/equipment/:category/:uniqueName" element={<><ItemDetailView domain={domain} /><Location /></>} /></Routes>
    </MemoryRouter>,
  );
afterEach(cleanup);

describe('detalle de un ítem', () => {
  it('muestra los datos del arma, con los números redondeados', async () => {
    renderDetail('/equipment/weapons/tetra', 'weapon');
    expect(await screen.findByRole('heading', { name: 'Tetra' })).toBeInTheDocument();
    expect(screen.getByText('Primary (Rifle)')).toBeInTheDocument();
    expect(screen.getByText('7 required')).toBeInTheDocument();
    expect(screen.getByText('Tradeable')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Stats' })).toHaveTextContent('Total46');
    expect(screen.getByRole('button', { name: 'Kinetic Ricochet' })).toBeInTheDocument();
  });

  it('señalar otra versión la compara; un clic la abre', async () => {
    renderDetail('/equipment/weapons/tetra', 'weapon');
    const versions = within(await screen.findByRole('region', { name: 'Versions' }));
    expect(versions.getByRole('button', { name: 'Tetra' })).toHaveAttribute('aria-current', 'true');
    const other = versions.getByRole('button', { name: 'Tetra Prime' });
    await userEvent.hover(other);
    expect(screen.getByRole('group', { name: 'Stats' })).toHaveTextContent('Total4660');
    await userEvent.click(other);
    expect(await screen.findByRole('heading', { name: 'Tetra Prime' })).toBeInTheDocument();
    expect(screen.getByText('/equipment/weapons/tetra-prime')).toBeInTheDocument();
  });

  it('las habilidades se ven de a una, también con el teclado', async () => {
    renderDetail('/equipment/warframes/valkyr', 'warframe');
    const panel = await screen.findByRole('tabpanel', { name: 'Rip Line' });
    expect(panel).toHaveTextContent('Range75m');
    await userEvent.click(screen.getByRole('tab', { name: 'Rip Line' }));
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tabpanel', { name: 'Warcry' })).toHaveTextContent('A rallying cry.');
    await userEvent.click(screen.getByRole('tab', { name: 'Passive' }));
    expect(screen.getByRole('tabpanel', { name: 'Passive' })).toHaveTextContent('No implementado');
    expect(screen.queryByRole('region', { name: 'Versions' })).toBeNull();
  });

  it('avisa cuando el ítem no existe', async () => {
    renderDetail('/equipment/weapons/nada', 'weapon');
    expect(await screen.findByText('No se encontró: nada')).toBeInTheDocument();
  });
});
