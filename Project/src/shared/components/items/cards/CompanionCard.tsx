import type { Companion } from "@shared/types";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText } from "@shared/components/UnavailableHint";
import BaseItemCard from "./BaseItemCard";
import CompanionDetailsPopover from "@shared/components/popovers/popovers/companion-details-popover";

/**
 * CompanionCard - Card especializada para companions.
 */

type CompanionCardProps = {
  item: Companion;
  isSelected?: boolean;
  onClick?: (item: Companion) => void;
  /** Por qué no se puede elegir este ítem, si no se puede. */
  unavailableHint?: (item: Companion) => string | undefined;
};

const CompanionCard = ({
  item,
  isSelected = false,
  onClick,
  unavailableHint,
}: CompanionCardProps) => {
  const hint = unavailableHint?.(item);
  return (
    <CustomPopover
      popover={hint ? <HintText>{hint}</HintText> : <CompanionDetailsPopover item={item} />}
      placement="right-start"
    >
      <BaseItemCard
        item={item}
        isSelected={isSelected}
        isDisabled={!!hint}
        onClick={() => onClick?.(item)}
      />
    </CustomPopover>
  );
};

export default CompanionCard;
