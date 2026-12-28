// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MenuProvider } from '@providers/Menu/menu-context';
import { ensembleStore } from '@core/intention/ensemble-store';
import { bearerAt } from '@shared/types/scene-compose';
import UpgradeFooter from './UpgradeFooter';

const item = vi.hoisted(() => ({ name: 'Kuva Nukor' }));
vi.mock('@providers/Shell/shell-context', () => ({ useShell: () => ({ entityId: 'secondary_weapon' }) }));
vi.mock('@providers/Ensemble/use-equipped-items', () => ({ useEquippedItems: () => ({ secondary: { name: item.name } }) }));

beforeEach(() => ensembleStore.setItem('secondary', '/nukor'));
afterEach(() => { cleanup(); ensembleStore.clear(); });

const renderFooter = () => render(<MemoryRouter><MenuProvider><UpgradeFooter /></MenuProvider></MemoryRouter>);
const valence = () => bearerAt(ensembleStore.getState(), 'secondary')?.valence;

it('Actions → Valence Fusion loads element and percent, removes them and closes with Escape', async () => {
  item.name = 'Kuva Nukor';
  const user = userEvent.setup();
  renderFooter();
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('button', { name: /Valence Fusion/ }));
  await user.click(screen.getByRole('button', { name: 'Toxin' }));
  expect(valence()).toEqual({ element: 'toxin', percent: 60 });
  fireEvent.change(screen.getByRole('slider', { name: 'Bonus' }), { target: { value: '25' } });
  expect(valence()).toEqual({ element: 'toxin', percent: 25 });
  await user.click(screen.getByRole('button', { name: 'Remove' }));
  expect(valence()).toBeUndefined();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps Actions unavailable for a weapon without valence', () => {
  item.name = 'Braton Prime';
  renderFooter();
  expect(screen.getByRole('button', { name: 'Actions' })).toBeDisabled();
});
