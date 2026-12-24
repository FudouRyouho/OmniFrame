// @vitest-environment jsdom
import { MemoryRouter, Route, Routes } from 'react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ShellProvider } from '@providers/Shell/shell-context';
import EquipmentLayout from './EquipmentLayout';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShellProvider>
        <Routes>
          <Route path="/equipment" element={<EquipmentLayout />}>
            <Route path="*" element={<p>contenido</p>} />
          </Route>
        </Routes>
      </ShellProvider>
    </MemoryRouter>,
  );

afterEach(cleanup);

describe('EquipmentLayout', () => {
  it('la colección lleva las siete pestañas y el buscador', () => {
    renderAt('/equipment/weapons');
    expect(screen.getAllByRole('link')).toHaveLength(7);
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });

  it('el detalle no lleva la barra, porque ahí no filtra nada', () => {
    renderAt('/equipment/weapons/boltor-prime');
    expect(screen.getByText('contenido')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
