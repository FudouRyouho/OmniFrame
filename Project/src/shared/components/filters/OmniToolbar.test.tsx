// @vitest-environment jsdom
import { existsSync } from 'node:fs';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FilterProvider } from './context';
import { COMPANION_FILTERS, WARFRAME_FILTERS, WEAPON_FILTERS } from './filter-categories';
import OmniToolbar from './OmniToolbar';
import type { ItemOrder } from '@lib/item-orders';

const TABS = [
  { path: '/equipment/warframes', label: 'Warframes', filters: WARFRAME_FILTERS },
  { path: '/equipment/companions', label: 'Companions', filters: COMPANION_FILTERS },
];

const Harness = () => {
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<ItemOrder>('Name');
  const [category, setCategory] = useState('all');
  const [family, setFamily] = useState('all');
  return (
    <FilterProvider value={{ search, setSearch, order, setOrder, category, setCategory, family, setFamily, resetFilters: () => {} }}>
      <OmniToolbar tabs={TABS} />
      <output>{[search, order, category, family].join('|')}</output>
    </FilterProvider>
  );
};

const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><Harness /></MemoryRouter>);
const state = () => screen.getByRole('status').textContent;

// jsdom no lo trae y Headless UI lo usa al cerrar la lista.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
afterEach(cleanup);

describe('OmniToolbar', () => {
  it('marca la pestaña actual y muestra sólo sus filtros', () => {
    renderAt('/equipment/warframes');
    expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Warframes');
    expect(screen.getByRole('button', { name: 'Stealth' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Beast' })).not.toBeInTheDocument();
  });

  it('el segundo nivel aparece con su categoría y conserva el primero', async () => {
    renderAt('/equipment/companions');
    expect(screen.queryByRole('group', { name: 'Beast' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Beast' }));
    const sub = within(screen.getByRole('group', { name: 'Beast' }));
    await userEvent.click(sub.getByRole('button', { name: 'Kavat' }));
    expect(state()).toBe('|Name|beast|kavat');
    await userEvent.click(sub.getByRole('button', { name: 'All' }));
    expect(state()).toBe('|Name|beast|all');
    await userEvent.click(sub.getByRole('button', { name: 'Kavat' }));
    await userEvent.click(screen.getByRole('button', { name: 'Robotic' }));
    expect(state()).toBe('|Name|robotic|all');
  });

  it('arriba dice el filtro bajo el mouse y vuelve al elegido', async () => {
    renderAt('/equipment/warframes');
    const group = screen.getByRole('group', { name: 'Categoría' });
    expect(group).toHaveTextContent('All');
    await userEvent.hover(screen.getByRole('button', { name: 'Damage' }));
    expect(group).toHaveTextContent('Damage');
    await userEvent.unhover(screen.getByRole('button', { name: 'Damage' }));
    expect(group).toHaveTextContent('All');
  });

  it('busca y ordena', async () => {
    renderAt('/equipment/warframes');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'ash');
    await userEvent.click(screen.getByRole('button', { name: 'Orden: Name' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Mastery rank' }));
    expect(state()).toBe('ash|Mastery rank|all|all');
  });
});

describe('iconos de los filtros', () => {
  const icons = [...WARFRAME_FILTERS, ...WEAPON_FILTERS, ...COMPANION_FILTERS].flatMap((c) => [c, ...(c.subcategories ?? [])]);
  // Sin equivalente en la wiki: lo aporta el usuario.
  const missing = ['/assets/ui/Category/Companion/Hound.png'];

  it('existen todos, salvo los que se sabe que faltan', () => {
    expect(icons.map(({ icon }) => icon).filter((icon) => !existsSync(`public${icon}`))).toEqual(missing);
  });
});
