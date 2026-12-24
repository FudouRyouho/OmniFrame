import type { Arcane } from "@shared/types";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText } from "@shared/components/UnavailableHint";
import BaseItemCard from "./BaseItemCard";
import ArcaneDetailsPopover from "@shared/components/popovers/popovers/arcane-details-popover";

/**
 * ArcaneCard - Card especializada para arcanes.
 */

type ArcaneCardProps = {
  item: Arcane;
  isSelected?: boolean;
  /** Se ve, pero no se puede elegir. */
  isDisabled?: boolean;
  hint?: string;
  onClick?: (item: Arcane) => void;
};

const ArcaneCard = ({ item, isSelected = false, isDisabled = false, hint, onClick }: ArcaneCardProps) => {
  return (
    <CustomPopover
      popover={<><ArcaneDetailsPopover item={item} />{hint && <HintText>{hint}</HintText>}</>}
      placement="right-start"
    >
      <BaseItemCard
        item={item}
        isSelected={isSelected}
        isDisabled={isDisabled}
        onClick={() => onClick?.(item)}
      />
    </CustomPopover>
  );
};

export default ArcaneCard;
