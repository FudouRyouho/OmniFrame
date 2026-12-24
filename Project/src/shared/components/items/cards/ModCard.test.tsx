// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { Mod } from '@shared/types';
import ModCard from './ModCard';

const mods = (await new NodeAdapter().read('mods')) as Mod[];
const vitality = mods.find((mod) => mod.name === 'Vitality')!;

afterEach(cleanup);

describe('ModCard', () => {
  it('contraída muestra nombre y costo, sin el efecto', () => {
    render(<ModCard item={vitality} />);
    expect(screen.getByText('Vitality')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.queryByText('+100% Health')).toBeNull();
  });

  it('al pasar el mouse muestra el efecto y la aclaración', async () => {
    render(<ModCard item={vitality} hint="Ya está equipado" />);
    await userEvent.hover(screen.getByRole('button'));
    expect(await screen.findByText('+100% Health')).toBeInTheDocument();
    expect(screen.getByText('Ya está equipado')).toBeInTheDocument();
  });

  it('avisa el mod elegido', async () => {
    const onClick = vi.fn();
    render(<ModCard item={vitality} onClick={onClick} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledWith(vitality);
  });

  it('lo no implementado lleva el sello en lugar de los rangos y no se elige', async () => {
    const onClick = vi.fn();
    const { container } = render(<ModCard item={vitality} isDisabled isNotImplemented onClick={onClick} />);
    expect(screen.getByText('No implementado')).toBeInTheDocument();
    expect(container.querySelector('.omni-mod__rank')).toBeNull();
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
});
