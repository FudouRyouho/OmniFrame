import { describe, expect, it } from 'vitest';
import { resolveShell } from './shell-context';

describe('resolveShell — título y pie', () => {
  it.each([
    ['/arsenal', { section: 'Arsenal' }],
    ['/arsenal/swap/primary_weapon', { section: 'Arsenal', item: 'Primary' }],
    ['/arsenal/swap/companionWeapon', { section: 'Arsenal', item: 'Companion Weapon' }],
    ['/arsenal/upgrade/warframe', { section: 'Upgrades', item: { channel: 'warframe' } }],
    ['/arsenal/incarnon/secondary_weapon', { section: 'Incarnon', item: { channel: 'secondary' } }],
    ['/arsenal/archon-shards', { section: { channel: 'warframe' }, item: 'Archon Shards' }],
    ['/equipment/archwing-weapons', { section: 'Equipment', item: 'archwing weapons' }],
    ['/equipment/weapons/boltor-prime', { section: 'Item Details' }],
    ['/options', { section: 'Options', item: 'Theme' }],
    ['/profile', { section: 'Profile' }],
  ])('%s', (path, title) => {
    expect(resolveShell(path).title).toEqual(title);
  });

  it('el detalle de un ítem y Upgrade suman acciones al pie', () => {
    expect(resolveShell('/arsenal/upgrade/warframe').footerKind).toBe('upgrade');
    expect(resolveShell('/arsenal/archon-shards').footerKind).toBe('archon-shards');
    expect(resolveShell('/arsenal/incarnon/primary_weapon').footerKind).toBe('incarnon');
    expect(resolveShell('/equipment/weapons/boltor-prime').footerKind).toBe('item-details');
    expect(resolveShell('/equipment/weapons').footerKind).toBe('none');
    expect(resolveShell('/arsenal').footerKind).toBe('none');
  });
});
