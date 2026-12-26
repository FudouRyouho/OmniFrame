// @vitest-environment jsdom
import { MemoryRouter } from 'react-router';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuProvider } from '@providers/Menu/menu-context';
import { ShellProvider } from '@providers/Shell/shell-context';
import Hud from './Hud';

vi.mock('@providers/Ensemble/use-equipped-items', () => ({
  useEquippedItems: () => ({ warframe: { name: 'Valkyr Prime' }, primary: { name: 'Prisma Tetra' } }),
}));
vi.mock('@providers/Ensemble/use-view-model', () => ({ useViewModel: () => ({ entities: [] }) }));
vi.mock('@shared/view-model', () => ({ countActiveChannels: () => 2 }));

const renderAt = (path: string) =>
  render(<MemoryRouter initialEntries={[path]}><ShellProvider><MenuProvider><Hud>contenido</Hud></MenuProvider></ShellProvider></MemoryRouter>);

afterEach(cleanup);

describe('encabezado', () => {
  it.each([
    ['/arsenal/upgrade/warframe', 'Upgrades/Valkyr Prime'],
    ['/arsenal/archon-shards', 'Valkyr Prime/Archon Shards'],
    ['/arsenal/upgrade/melee_weapon', 'Upgrades'],
    ['/equipment/weapons/boltor-prime', 'Item Details'],
  ])('%s dice «%s»', (path, title) => {
    renderAt(path);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
  });

  it('el panel del loadout sale con el mouse y suma los ítems al abrir el menú', async () => {
    renderAt('/arsenal');
    const avatar = screen.getByRole('button', { name: 'Abrir menú (Esc)' });
    expect(screen.queryByRole('region', { name: 'Loadout activo' })).not.toBeInTheDocument();
    await userEvent.hover(avatar);
    expect(screen.getByRole('region', { name: 'Loadout activo' })).toHaveTextContent('2 de 4 canales');
    expect(screen.queryByText('Prisma Tetra')).not.toBeInTheDocument();
    await userEvent.click(avatar);
    expect(avatar).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Valkyr Prime', 'Prisma Tetra', 'Secondary: vacío', 'Melee: vacío']);
  });
});

describe('pie', () => {
  it('en el detalle, las acciones pendientes están apagadas y Back funciona', () => {
    renderAt('/equipment/weapons/boltor-prime');
    for (const name of ['Build', 'Similar', 'Wiki']) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
  });

  it('en el resto sólo está Back', () => {
    renderAt('/arsenal/swap/warframe');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Esc', 'Back']);
  });

  it('el Arsenal abre Advanced, y Advanced deja apagar las condiciones', async () => {
    renderAt('/arsenal');
    await userEvent.click(screen.getByRole('button', { name: 'Advanced' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Advanced/Arsenal');
    expect(screen.getByRole('checkbox', { name: 'Apply conditionals' })).toBeChecked();
  });
});
