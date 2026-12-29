/**
 * Adaptador de React sobre el store de la Capa A (canal 1, `DC-OQ-ENGINE-10-C`): refleja la build y
 * la modifica. Las stats y qué ítem participa en cada canal no salen de acá: ver `use-view-model.ts`.
 */
import { useSyncExternalStore, createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { Scene } from '@shared/types/scene';
import { ensembleStore } from '@core/intention/ensemble-store';

const subscribe = (listener: () => void) => ensembleStore.subscribe(listener);
const getScene = () => ensembleStore.getState();

/** La build tal como el usuario la declaró. Para las pantallas que editan slots. */
export function useEnsemble(): Scene {
  return useSyncExternalStore(subscribe, getScene);
}

type StoreAction = 'setItem' | 'setMod' | 'setArcane' | 'setShard' | 'setAbilities' | 'setEvolutionPerk' | 'setValence' | 'setActiveProfile' | 'clear';

const actions: Pick<typeof ensembleStore, StoreAction> = {
  setItem: (...args) => ensembleStore.setItem(...args),
  setMod: (...args) => ensembleStore.setMod(...args),
  setArcane: (...args) => ensembleStore.setArcane(...args),
  setShard: (...args) => ensembleStore.setShard(...args),
  setAbilities: (...args) => ensembleStore.setAbilities(...args),
  setEvolutionPerk: (...args) => ensembleStore.setEvolutionPerk(...args),
  setValence: (...args) => ensembleStore.setValence(...args),
  setActiveProfile: (...args) => ensembleStore.setActiveProfile(...args),
  clear: () => ensembleStore.clear(),
};

/** Las acciones que modifican la build. Son estables entre renders. */
export function useEnsembleActions() {
  return actions;
}

const EnsembleContext = createContext<typeof ensembleStore | null>(null);

export function EnsembleProvider({ children }: { children: ReactNode }) {
  return <EnsembleContext.Provider value={ensembleStore}>{children}</EnsembleContext.Provider>;
}

/** Acceso directo al store, para usos fuera de los hooks de arriba. */
export function useEnsembleStore() {
  const context = useContext(EnsembleContext);
  if (!context) throw new Error('useEnsembleStore debe usarse dentro de un EnsembleProvider');
  return context;
}
