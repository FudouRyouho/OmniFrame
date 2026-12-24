import type { ReactNode } from "react";
import Button from "@shared/components/controls/Button";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";

/** Lo que la pantalla del juego tiene alrededor de los slots y el arsenal todavía no soporta. */

export const Capacity = () => (
  <UnavailableHint hint={NOT_IMPLEMENTED}>
    <div className="wf-capacity"><p>Capacity</p><div /></div>
  </UnavailableHint>
);

export const RankBonuses = () => (
  <UnavailableHint hint={NOT_IMPLEMENTED}><Button disabled>Rank bonuses</Button></UnavailableHint>
);

const TOOLS: [label: string, drawing: ReactNode][] = [
  ["Share", <><circle cx="14" cy="14" r="12" /><path d="m11 17 6-6M12 9l2-2q3-2 5 0t0 5l-2 2M16 19l-2 2q-3 2-5 0t0-5l2-2" /></>],
  ["Rename", <path d="M15 4H4V24H24V13M11 17l2-5L23 2l3 3L16 15Z" />],
  ["Copy", <path d="M10 10H25V25H10ZM4 18V4H18" />],
];

export const ConfigTabs = () => (
  <div className="wf-tabs wf-configs" role="group" aria-label="Configs">
    <button type="button" aria-current="true">Config A</button>
    {["Config B", "Config C"].map((name) => (
      <UnavailableHint key={name} hint={NOT_IMPLEMENTED}><button type="button" disabled>{name}</button></UnavailableHint>
    ))}
    <div className="wf-configs__tools">
      {TOOLS.map(([label, drawing]) => (
        <UnavailableHint key={label} hint={NOT_IMPLEMENTED}>
          <button type="button" disabled aria-label={label}><svg viewBox="0 0 28 28" aria-hidden>{drawing}</svg></button>
        </UnavailableHint>
      ))}
    </div>
  </div>
);
