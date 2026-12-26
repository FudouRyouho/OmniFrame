/**
 * LA MARCA DEL EMISOR, VERIFICADA CONTRA EL CATÁLOGO — `contracts/emitter-class.ts`.
 *
 * `WEAPON_DAMAGE_ABILITIES` es **dato importado de la fuente**, no una regla derivada: la wiki enumera
 * qué habilidades trata el juego como armas, y su propio texto desmiente el criterio que insinúa
 * (*"usually projectile-based"* contra una tabla que incluye campos persistentes).
 *
 * Una lista importada tiene un modo de falla propio: **envejece en silencio**. Si DE renombra el path
 * de una habilidad o el catálogo se actualiza, la entrada deja de matchear y la marca simplemente no
 * aplica — sin error, sin warn, exactamente el modo de falla que esta campaña viene persiguiendo. Este
 * archivo es el consumidor que lo impide, y el mismo patrón que `curateEnemies` usa para `UNIT_CLASSES`.
 *
 * ⚠️ Lo que este test **no** hace es validar los stats de emisión (base damage, tipos, status, crit).
 * Esos viven en `references/wiki/mechanics/universal-weapon-bonuses.md` y entran al código cuando haya
 * una ley que los consuma — hoy `ability-instance.ts` declara los que su eje necesita.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { WEAPON_DAMAGE_ABILITIES, isWeaponDamageAbility } from '../contracts/emitter-class';

const overrides = (await new NodeAdapter().read('ability-stats.override')) as Record<string, { name?: string }>;

/**
 * Los warframes que la tabla de la fuente enumera — leídos del `.md`, no transcritos.
 *
 * Se ancla al **header de la tabla**, no a la sección: la sección puede ganar prosa y otras tablas
 * (ya pasó — la marca de discrepancia agregó una), y anclar al `##` contaba filas ajenas.
 */
const sourceWarframes = (): string[] => {
  const md = readFileSync('../references/wiki/mechanics/universal-weapon-bonuses.md', 'utf8');
  const fromHeader = md.split(/^\| Warframe \| Habilidad \|.*$/m)[1] ?? '';
  const names = fromHeader
    .split(/^(?!\|)/m)[0]                       // hasta la primera línea que no sea de tabla
    .split('\n')
    .filter((l) => l.startsWith('| ') && !l.includes('---'))
    .map((l) => l.split('|')[1]?.trim())
    .filter((n): n is string => Boolean(n));
  return [...new Set(names)];
};

describe('Weapon Damage Abilities — la marca contra el dato real', () => {
  it('cada `unique_name` declarado existe en el catálogo de habilidades', () => {
    const missing = WEAPON_DAMAGE_ABILITIES.filter((id) => !(id in overrides));
    expect(missing).toEqual([]);
  });

  it('cada entrada resuelve a una habilidad con nombre — no a un registro vacío', () => {
    const unnamed = WEAPON_DAMAGE_ABILITIES.filter((id) => !overrides[id]?.name);
    expect(unnamed).toEqual([]);
  });

  it('no hay duplicados: la lista es un conjunto', () => {
    expect(new Set(WEAPON_DAMAGE_ABILITIES).size).toBe(WEAPON_DAMAGE_ABILITIES.length);
  });

  /**
   * ⚠️ **LA DIRECCIÓN QUE FALTABA — y que dejó pasar un miss.**
   *
   * Los tests de arriba verifican que *lo declarado existe en el catálogo*. Ninguno verificaba que *lo
   * que la fuente enumera esté declarado*, así que **Uriel se omitió en silencio** en el primer pase:
   * la lista compilaba, resolvía y pasaba los tres tests, con un warframe menos.
   *
   * Una lista importada tiene dos modos de falla, no uno — sobra (entrada muerta) y **falta** (fuente
   * que creció). Éste cubre el segundo: si la wiki agrega un warframe a la tabla, el conteo se mueve y
   * hay que mirarlo. No compara ids porque el `unique_name` no dice de qué warframe es
   * (`DemonFrameCloneAbility` no menciona a Uriel), y derivarlo sería la misma inferencia que esta
   * campaña viene sacando del engine.
   */
  it('la tabla de la fuente no creció sin que lo miráramos', () => {
    const warframes = sourceWarframes();
    // 25 al 2026-12-26. Declarados todos menos Dante: ver `emitter-class.ts`.
    expect(warframes.length).toBe(25);
    expect(isWeaponDamageAbility('/Lotus/Powersuits/PowersuitAbilities/BryskoCardsAbility')).toBe(true);
    expect(warframes).toContain('Uriel');
    expect(warframes).toContain('Sirius');
  });

  /**
   * El nombre de la wiki es **display** y la clave del catálogo es el path de Lotus; casi nunca
   * coinciden. Ésta es la razón por la que la lista se resolvió contra el dato en vez de escribirse
   * de memoria, y el test la deja visible en vez de confiarla a un comentario.
   */
  it('la clave del catálogo no se deduce del nombre de la habilidad', () => {
    expect(overrides['/Lotus/Powersuits/PowersuitAbilities/GlaiveAbility']?.name).toBe('Shuriken');
    expect(overrides['/Lotus/Powersuits/PowersuitAbilities/ShieldRegenAbility']?.name).toBe('Polarize');
    expect(overrides['/Lotus/Powersuits/PowersuitAbilities/NezhaSashAbility']?.name).toBe('Warding Halo');
  });

  it('la pregunta es total: lo que no está en la lista no lleva la marca', () => {
    expect(isWeaponDamageAbility('/Lotus/Powersuits/PowersuitAbilities/FireBallAbility')).toBe(true);
    // Iron Skin existe y NO es weapon-damage: no emite instancia, muta un state.
    expect(isWeaponDamageAbility('/Lotus/Powersuits/PowersuitAbilities/IronSkinAbility')).toBe(false);
    expect(isWeaponDamageAbility(undefined)).toBe(false);
  });

  /** Fue el hueco declarado de la lista hasta que el catálogo la trajo. Sus stats siguen pendientes (#82). */
  it('Jade Stars (Sirius) está en el catálogo y lleva la marca', () => {
    const [id] = Object.entries(overrides).find(([, v]) => v?.name === 'Jade Stars') ?? [];
    expect(id).toBeDefined();
    expect(isWeaponDamageAbility(id)).toBe(true);
  });
});
