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

it('a stat with a tooltip can be focused and marks that it has details', () => {
  render(<StatTable stats={[
    { key: 'AVATAR_ADD_ARMOUR', label: 'ARMOR', value: '725', tip: { text: ['Reduces damage.'], details: ['Tau'] } },
    { key: 'AVATAR_ADD_HEALTH_MAX', label: 'HEALTH', value: '1205', tip: { text: ['Sustains damage.'], details: [] } },
  ]} />);
  expect(row('armor').querySelector('span[tabindex]')).toHaveTextContent('armor◆');
  expect(row('health').querySelector('span[tabindex]')).toHaveTextContent('health');
  expect(row('health').textContent).not.toContain('◆');
});
