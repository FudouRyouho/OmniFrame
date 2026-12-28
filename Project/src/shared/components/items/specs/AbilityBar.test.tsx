// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { Warframe } from '@shared/types';
import AbilityBar from './AbilityBar';

afterEach(cleanup);

const saryn = {
  passive_description: '',
  abilities: [{
    name: 'Toxic Lash', description: 'Extra Toxin.', image_name: '',
    stats: { groups: [{ stats: [{ label: 'Duration: |val1|s', base_value: 45 }, { label: 'Casts: |val1|', base_value: 1 }] }] },
  }],
} as unknown as Warframe;

it('al señalar una habilidad muestra sus números base y los de la build', async () => {
  render(<AbilityBar warframe={saryn} resolve={({ base_value }) => (base_value === 45 ? [58.5] : [1])} />);
  await userEvent.hover(screen.getByLabelText('Toxic Lash'));
  expect((await screen.findByText('Duration')).closest('div')).toHaveTextContent('45s58.5s');
  expect(screen.getByText('Casts').closest('div')).toHaveTextContent(/^Casts1$/);
});

it('con onToggle cada habilidad es un botón que dice si está activa; la pasiva no', async () => {
  const onToggle = vi.fn();
  render(<AbilityBar warframe={saryn} active={new Set([0])} onToggle={onToggle} />);
  const button = screen.getByRole('button', { name: 'Toxic Lash' });
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByRole('button')).toHaveLength(1);
  await userEvent.click(button);
  expect(onToggle).toHaveBeenCalledWith(0);
});
