import type { ReactNode } from "react";
import CustomPopover from "./CustomPopover";

export const NOT_IMPLEMENTED = "No implementado";

/** El texto del tooltip, para quien ya compone su propio `CustomPopover`. */
export const HintText = ({ children }: { children: ReactNode }) => (
  <div className="border border-ui-primary/40 bg-ui-shade/90 px-3 py-1.5 text-xs text-ui-primary">{children}</div>
);

/**
 * Explica al pasar el mouse o enfocar por qué algo está deshabilitado. Envuelve el control porque un
 * botón deshabilitado no emite eventos. Sin `hint` devuelve los hijos tal cual.
 */
export default function UnavailableHint({ hint, children }: { hint?: string; children: ReactNode }) {
  if (!hint) return <>{children}</>;
  return (
    <CustomPopover popover={<HintText>{hint}</HintText>} placement="right">
      <span className="block cursor-help" tabIndex={0} aria-label={hint}>{children}</span>
    </CustomPopover>
  );
}
