import { useState, type KeyboardEvent } from "react";
import type { Warframe } from "@shared/types";
import { abilityEntries } from "@lib/ability-entries";
import { InfoTip } from "@shared/components/InfoTip";
import IconOrName from "@shared/components/IconOrName";
import BaseStatTable from "@shared/components/items/specs/BaseStatTable";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";

const STEPS: Partial<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 };

/** Las habilidades de a una: la barra elige y debajo va su texto con los valores base. */
const AbilityTabs = ({ warframe }: { warframe: Warframe }) => {
  const entries = abilityEntries(warframe);
  const [selected, setSelected] = useState(Math.min(1, entries.length - 1));
  const { name, text, notes, groups } = entries[selected];

  const step = (event: KeyboardEvent<HTMLElement>) => {
    const by = STEPS[event.key];
    if (!by) return;
    const next = (selected + by + entries.length) % entries.length;
    setSelected(next);
    event.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[next]?.focus();
  };

  return (
    <div className="wf-abilitytabs">
      <div className="wf-abilities" role="tablist" aria-label="Abilities" onKeyDown={step}>
        {entries.map((entry, index) => (
          <button
            key={entry.name}
            type="button"
            role="tab"
            aria-label={entry.name}
            aria-selected={index === selected}
            tabIndex={index === selected ? 0 : -1}
            onClick={() => setSelected(index)}
          >
            <IconOrName src={entry.icon} name={entry.name} />
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={name}>
        <InfoTip title={name} lines={[text || NOT_IMPLEMENTED, ...notes]} />
        {groups.length > 0 && <div className="wf-stats"><BaseStatTable groups={groups} /></div>}
      </div>
    </div>
  );
};

export default AbilityTabs;
