/**
 * El store de la Capa A: guarda la build como `Scene` y no conoce React ni el motor.
 */
import { describe, it, expect, vi } from 'vitest';
import { EnsembleStore } from '../ensemble-store';
import { EMPTY_SCENE } from '@shared/types/scene';
import { bearerAt } from '@shared/types/scene-compose';

const VOLT = '/Lotus/Powersuits/Volt/Volt';
const BRATON = 'weapon:braton';
const SOMA = 'weapon:soma';
const SERRATION = { uniqueName: 'mod:serration', level: 10 };
const SPLIT_CHAMBER = { uniqueName: 'mod:split-chamber', level: 5 };

describe('EnsembleStore — escribe `Scene`', () => {
  it('arranca en la escena vacía y no comparte referencia con ella', () => {
    const store = new EnsembleStore();
    expect(store.getState()).toEqual(EMPTY_SCENE);
    store.setItem('warframe', VOLT);
    expect(bearerAt(EMPTY_SCENE, 'warframe')).toBeUndefined();
  });

  it('equipar crea el portador en su lugar de la escena', () => {
    const store = new EnsembleStore();
    store.setItem('warframe', VOLT);
    store.setItem('primary', BRATON);
    expect(store.getState().squad[0]).toEqual({
      kind: 'onfoot',
      warframe: { uniqueName: VOLT, rank: 30 },
      weapons: { primary: { uniqueName: BRATON, rank: 30, activeProfile: 'base' } },
    });
  });

  it('cambiar de ítem empieza con los slots vacíos: los mods son del ítem, no del canal', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    store.setMod('primary', 0, SERRATION);
    store.setItem('primary', SOMA);
    expect(bearerAt(store.getState(), 'primary')).toEqual({ uniqueName: SOMA, rank: 30, activeProfile: 'base' });
  });

  it('volver a elegir el mismo ítem conserva la build y no notifica', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    store.setMod('primary', 0, SERRATION);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setItem('primary', BRATON);
    expect(bearerAt(store.getState(), 'primary')?.mods).toEqual({ 0: SERRATION });
    expect(listener).not.toHaveBeenCalled();
  });

  it('quitar un ítem borra el portador con lo que llevaba montado', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    store.setMod('primary', 0, SERRATION);
    store.setItem('primary', null);
    expect(bearerAt(store.getState(), 'primary')).toBeUndefined();
  });

  it('mods y arcanos se montan y se quitan por slot sin tocar a los demás', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    store.setMod('primary', 0, SERRATION);
    store.setMod('primary', 101, SPLIT_CHAMBER);
    store.setArcane('primary', 0, { uniqueName: 'arcane:merciless', rank: 5 });
    store.setMod('primary', 0, null);
    expect(bearerAt(store.getState(), 'primary')).toMatchObject({
      mods: { 101: SPLIT_CHAMBER },
      arcanes: { 0: { uniqueName: 'arcane:merciless', rank: 5 } },
    });
    expect(bearerAt(store.getState(), 'primary')?.mods).not.toHaveProperty('0');
  });

  it('montar sobre un canal vacío tira: no se inventa un portador', () => {
    expect(() => new EnsembleStore().setMod('primary', 0, SERRATION)).toThrow(/primary/);
  });

  it('el arma de compañero cuelga del compañero', () => {
    const store = new EnsembleStore();
    expect(() => store.setItem('companion_weapon', 'weapon:sweeper')).toThrow(/compañero/);
    store.setItem('companion', 'companion:dethcube');
    store.setItem('companion_weapon', 'weapon:sweeper');
    store.setMod('companion_weapon', 0, SERRATION);
    expect(bearerAt(store.getState(), 'companion')?.weapon?.mods).toEqual({ 0: SERRATION });
    store.setItem('companion', null);
    expect(bearerAt(store.getState(), 'companion_weapon')).toBeUndefined();
  });

  it('los shards ocupan los primeros lugares libres y se reemplazan o quitan por posición', () => {
    const store = new EnsembleStore();
    const shard = (effectId: string) => ({ uniqueName: 'shard:crimson', effectId, isTauforged: false });
    store.setItem('warframe', VOLT);
    store.setShard(3, shard('a'));
    store.setShard(4, shard('b'));
    store.setShard(0, shard('c'));
    expect(bearerAt(store.getState(), 'warframe')?.shards).toEqual([shard('c'), shard('b')]);
    store.setShard(0, null);
    expect(bearerAt(store.getState(), 'warframe')?.shards).toEqual([shard('b')]);
  });

  it('perfil y perks de evolución viven en el arma', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    store.setActiveProfile('primary', 'incarnon_form');
    store.setEvolutionPerk('primary', 2, 'perk-a');
    store.setEvolutionPerk('primary', 3, 'perk-b');
    store.setEvolutionPerk('primary', 2, null);
    expect(bearerAt(store.getState(), 'primary')).toMatchObject({
      activeProfile: 'incarnon_form',
      evolutionPerks: { 3: 'perk-b' },
    });
    expect(bearerAt(store.getState(), 'primary')?.evolutionPerks).not.toHaveProperty('2');
  });

  it('escribe las habilidades activas del warframe', () => {
    const store = new EnsembleStore();
    store.setItem('warframe', VOLT);
    store.setAbilities([{ uniqueName: 'ability:speed' }]);
    expect(bearerAt(store.getState(), 'warframe')?.abilities).toEqual([{ uniqueName: 'ability:speed' }]);
  });

  it('loads the valence bonus of a weapon, removes it with null and drops it with the weapon', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    store.setValence('primary', { element: 'toxin', percent: 60 });
    expect(bearerAt(store.getState(), 'primary')?.valence).toEqual({ element: 'toxin', percent: 60 });
    store.setValence('primary', null);
    expect(bearerAt(store.getState(), 'primary')).not.toHaveProperty('valence');
    store.setValence('primary', { element: 'heat', percent: 25 });
    store.setItem('primary', 'another-weapon');
    expect(bearerAt(store.getState(), 'primary')).not.toHaveProperty('valence');
  });

  it('cada cambio entrega una escena nueva y deja intacta la anterior', () => {
    const store = new EnsembleStore();
    store.setItem('primary', BRATON);
    const before = store.getState();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.setMod('primary', 0, SERRATION);
    expect(store.getState()).not.toBe(before);
    expect(bearerAt(before, 'primary')?.mods).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.clear();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState()).toEqual(EMPTY_SCENE);
  });
});
