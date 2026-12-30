/**
 * Qué puede computar el motor de algo que se monta: se le pregunta al motor, no a una lista.
 *
 * Compara los nodos de la escena con y sin lo montado. Mira los nodos enteros y no sólo el valor
 * final: un `+100% de escudo` sobre un warframe sin escudo aterriza aunque el final siga en cero.
 */
import type { Scene } from '@shared/types/scene';
import { consume } from './consume';

/**
 * - `computed`: cambia la build en reposo.
 * - `conditional`: sólo la cambia con una condición o acumulación activa, o actúa sobre el enemigo.
 * - `none`: el motor no lo modela.
 */
export type EffectSupport = 'computed' | 'conditional' | 'none';

const AT_REST = { flags: {} };

/** Todo acumulador alto: cada familia recorta en su propio tope. Sin `flags`, el bridge las activa todas. */
const EVERYTHING_ACTIVE = { variables: new Proxy<Record<string, number>>({}, { get: () => 100 }) };

type Entities = ReturnType<ReturnType<typeof consume>['snapshot']>;

const serialize = (entities: Entities): string => JSON.stringify(entities.map(({ id, attributes }) => [id, attributes]));

/** Los ítems del jugador: un enemigo no tiene `domain`. */
const ownNodes = (scene: Scene): string =>
  serialize(consume(scene, AT_REST).snapshot().filter((entity) => entity.domain !== undefined));

const allNodes = (scene: Scene): string =>
  serialize(consume(scene, EVERYTHING_ACTIVE, { assumeThresholds: true }).snapshot());

/** Los nodos que lo montado cambia, con todo activo. */
export function changedAttributes(base: Scene, mounted: Scene): Set<string> {
  const snapshot = (scene: Scene) => consume(scene, EVERYTHING_ACTIVE, { assumeThresholds: true }).snapshot();
  const before = new Map(snapshot(base).map(({ id, attributes }) => [id, attributes]));
  return new Set(snapshot(mounted).flatMap(({ id, attributes }) => Object.entries(attributes)
    .filter(([attr, node]) => JSON.stringify(before.get(id)?.[attr]) !== JSON.stringify(node))
    .map(([attr]) => attr)));
}

/** Prepara la comparación contra `base`, que se simula una sola vez. */
export function createEffectProbe(base: Scene): (mounted: Scene) => EffectSupport {
  const atRest = ownNodes(base);
  const everythingActive = allNodes(base);
  return (mounted) => {
    if (ownNodes(mounted) !== atRest) return 'computed';
    if (allNodes(mounted) !== everythingActive) return 'conditional';
    return 'none';
  };
}
