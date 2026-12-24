/**
 * Capa D, lente D1: de la build al contrato que consume la UI. Une A → B → C → D sin conocer React.
 */
import type { Scene } from '@shared/types/scene';
import { project, type ViewModelContract } from '@shared/view-model';
import { consume } from '@core/engine/output/consume';

interface SceneStore {
  getState(): Scene;
}

/** Sin condiciones activas, como el arsenal del juego y como la consola: un bono "al matar" no se suma. */
const AT_REST = { flags: {} };

/**
 * Devuelve un lector que simula una sola vez por escena. El store reemplaza la escena en cada cambio,
 * así que la referencia identifica la build y todas las pantallas comparten el mismo resultado.
 */
export function createViewModelSource(store: SceneStore): () => ViewModelContract {
  let resolved: { scene: Scene; viewModel: ViewModelContract } | null = null;
  return () => {
    const scene = store.getState();
    if (resolved?.scene !== scene) {
      resolved = { scene, viewModel: project(consume(scene, AT_REST).snapshot()) };
    }
    return resolved.viewModel;
  };
}
