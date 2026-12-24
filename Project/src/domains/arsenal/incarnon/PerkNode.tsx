import type { ButtonHTMLAttributes } from "react";
import CustomPopover from "@shared/components/CustomPopover";
import IconOrName from "@shared/components/IconOrName";
import { InfoTip } from "@shared/components/InfoTip";
import { ROMAN, tierName } from "./perk-text";
import type { IncarnorPerk } from "./use-incarnon-catalog";

interface PerkNodeProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tier: string;
  /** Sin perk, el nodo muestra el número de su evolución. */
  perk?: IncarnorPerk;
  lines: string[];
  /** El tooltip de la evolución la nombra; el de un perk para elegir, no. */
  showsTier?: boolean;
  note?: string;
}

/** El disco de una evolución o de un perk. */
const PerkNode = ({ tier, perk, lines, showsTier = false, note, ...button }: PerkNodeProps) => {
  const title = tierName(tier);
  const name = perk?.name ?? "";
  return (
    <CustomPopover
      // En el anillo se abre hacia adentro; en la lista, arriba, para no tapar los otros perks.
      placement={showsTier ? "left" : "top"}
      maxWidth="none"
      popover={
        <InfoTip subtitle={perk && showsTier ? title : undefined} title={perk ? name : title} note={note} lines={perk ? lines : ["Empty"]} />
      }
    >
      <button type="button" className="wf-evo" data-first={tier === "1" || undefined} data-empty={!perk || undefined} {...button}>
        {perk ? (
          <IconOrName src={perk.image_name && `/assets/incarnon-evolutions/${perk.image_name}`} name={name} />
        ) : (
          ROMAN[Number(tier)]
        )}
      </button>
    </CustomPopover>
  );
};

export default PerkNode;
