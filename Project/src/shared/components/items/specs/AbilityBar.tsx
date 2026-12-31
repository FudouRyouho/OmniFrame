import type { Warframe } from "@shared/types";
import { abilityEntries, type AbilityResolver } from "@lib/ability-entries";
import CustomPopover from "@shared/components/CustomPopover";
import IconOrName from "@shared/components/IconOrName";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { InfoTip } from "@shared/components/InfoTip";
import BaseStatTable from "./BaseStatTable";

interface AbilityBarProps {
  warframe: Warframe;
  /** Los números de la build. Donde difieren de los base se ven los dos. */
  resolve?: AbilityResolver;
  /** Which abilities are active, by their index in `warframe.abilities`. */
  active?: ReadonlySet<number>;
  /** Makes the abilities clickable. The passive never is. */
  onToggle?: (index: number) => void;
}

/** La pasiva y las habilidades, con su descripción y sus números. */
const AbilityBar = ({ warframe, resolve, active, onToggle }: AbilityBarProps) => {
  const built = resolve && abilityEntries(warframe, resolve);
  return (
    <ul className="wf-abilities" aria-label="Abilities">
      {abilityEntries(warframe).map(({ name, text, icon, notes, groups }, index) => (
        <li key={name}>
          <CustomPopover popover={(
            <InfoTip title={name} lines={[text || NOT_IMPLEMENTED, ...notes]}>
              {groups.length > 0 && <div className="wf-stats"><BaseStatTable groups={groups} compared={built?.[index].groups} /></div>}
            </InfoTip>
          )} placement="left" maxWidth="none">
            {/* The first entry is the passive. */}
            {onToggle && index > 0 ? (
              <button type="button" aria-label={name} aria-pressed={active?.has(index - 1) ?? false} onClick={() => onToggle(index - 1)}>
                <IconOrName src={icon} name={name} />
              </button>
            ) : (
              <span tabIndex={0} aria-label={name}><IconOrName src={icon} name={name} /></span>
            )}
          </CustomPopover>
        </li>
      ))}
    </ul>
  );
};

export default AbilityBar;
