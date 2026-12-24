import type { Warframe } from "@shared/types";
import { abilityEntries } from "@lib/ability-entries";
import CustomPopover from "@shared/components/CustomPopover";
import IconOrName from "@shared/components/IconOrName";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { InfoTip } from "@shared/components/InfoTip";

/** La pasiva y las habilidades, con su descripción. Los números quedan para cuando los dé el motor. */
const AbilityBar = ({ warframe }: { warframe: Warframe }) => (
  <ul className="wf-abilities" aria-label="Abilities">
    {abilityEntries(warframe).map(({ name, text, icon }) => (
      <li key={name}>
        <CustomPopover popover={<InfoTip title={name} lines={[text || NOT_IMPLEMENTED]} />} placement="left" maxWidth="none">
          <span tabIndex={0} aria-label={name}><IconOrName src={icon} name={name} /></span>
        </CustomPopover>
      </li>
    ))}
  </ul>
);

export default AbilityBar;
