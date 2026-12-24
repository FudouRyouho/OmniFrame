import type { Warframe } from "@shared/types";
import { resolveLocalImageUrl } from "@lib/image-url";
import CustomPopover from "@shared/components/CustomPopover";
import IconOrName from "@shared/components/IconOrName";
import { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { InfoTip } from "@shared/components/InfoTip";

/** Un texto con huecos (`|PERCENT|`) cuyo valor nadie resuelve todavía. */
const hasUnresolvedValue = (text: string) => /\|(?!DT_)\w+\|/.test(text);

/** La pasiva y las habilidades, con su descripción. Los números quedan para cuando los dé el motor. */
const AbilityBar = ({ warframe }: { warframe: Warframe }) => {
  const passive = warframe.passive_description ?? "";
  const entries = [
    { name: "Passive", text: hasUnresolvedValue(passive) ? "" : passive, icon: undefined },
    ...warframe.abilities.map((ability) => ({
      name: ability.name,
      text: ability.description,
      icon: resolveLocalImageUrl(ability.image_name),
    })),
  ];

  return (
    <ul className="wf-abilities" aria-label="Abilities">
      {entries.map(({ name, text, icon }) => (
        <li key={name}>
          <CustomPopover popover={<InfoTip title={name} lines={[text || NOT_IMPLEMENTED]} />} placement="left" maxWidth="none">
            <span tabIndex={0} aria-label={name}><IconOrName src={icon} name={name} /></span>
          </CustomPopover>
        </li>
      ))}
    </ul>
  );
};

export default AbilityBar;
