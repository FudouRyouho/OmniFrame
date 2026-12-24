/**
 * Capa D, lente D1 (UI): el único borde por el que la interfaz recibe resultados del motor.
 * La lente hermana es D2, el oráculo de consola: las dos leen el mismo `project()`.
 */
import { useSyncExternalStore } from 'react';
import type { ViewModelContract } from '@shared/view-model';
import { ensembleStore } from '@core/intention/ensemble-store';
import { createViewModelSource } from './view-model-source';

const subscribe = (listener: () => void) => ensembleStore.subscribe(listener);
const getViewModel = createViewModelSource(ensembleStore);

export function useViewModel(): ViewModelContract {
  return useSyncExternalStore(subscribe, getViewModel);
}
