/**
 * Capa D: de dónde sale cada número de la build equipada y cuánto aporta cada pieza.
 */
import { useMemo } from 'react';
import { breakDownBuild, type BuildBreakdown } from '@core/engine/output/build-breakdown';
import { useEnsemble } from './EnsembleProvider';

export type { BuildInstance } from '@core/engine/contracts/build-instance';
export type {
  BuildBreakdown, BuildSource, EntityBreakdown, FormulaTerm, SourceContribution, StatFormula,
} from '@core/engine/output/build-breakdown';

/** `conditionals`: cada condición y cada buff con stacks al máximo, o la build en reposo como en el arsenal. */
export function useBuildBreakdown(conditionals: boolean): BuildBreakdown {
  const scene = useEnsemble();
  return useMemo(() => breakDownBuild(scene, { conditionals }), [scene, conditionals]);
}
