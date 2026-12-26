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
}

/** La pasiva y las habilidades, con su descripción y sus números. */
const AbilityBar = ({ warframe, resolve }: AbilityBarProps) => {
  const built = resolve && abilityEntries(warframe, resolve);
  return (
    <ul className="wf-abilities" aria-label="Abilities">
      {abilityEntries(warframe).map(({ name, text, icon, groups }, index) => (
        <li key={name}>
          <CustomPopover popover={(
            <InfoTip title={name} lines={[text || NOT_IMPLEMENTED]}>
              {groups.length > 0 && <div className="wf-stats"><BaseStatTable groups={groups} compared={built?.[index].groups} /></div>}
            </InfoTip>
          )} placement="left" maxWidth="none">
            <span tabIndex={0} aria-label={name}><IconOrName src={icon} name={name} /></span>
          </CustomPopover>
        </li>
      ))}
    </ul>
  );
};

export default AbilityBar;
