// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { toStatEntries } from '@lib/format/stat-entry';
import StatTable from './StatTable';

afterEach(cleanup);

const row = (name: string) => screen.getByText(name).closest('dt')!;

it('cada tipo de daño lleva su icono y el resto de las stats no', () => {
  render(<StatTable stats={toStatEntries([
    { id: 'WEAPON_ADD_DAMAGE', value: 20, unit: '' },
    { id: 'WEAPON_ADD_ELECTRICITY_DAMAGE', value: 12, unit: '' },
    { id: 'WEAPON_ADD_FIRE_RATE', value: 5, unit: '' },
  ] as Parameters<typeof toStatEntries>[0])} />);
  expect(row('electricity').querySelector('img')).toHaveAttribute('src', '/assets/damage-type/electric-colored.png');
  expect(row('damage').querySelector('img')).toBeNull();
  expect(row('fire rate').querySelector('img')).toBeNull();
});
