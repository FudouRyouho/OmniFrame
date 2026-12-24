import type { Weapon } from "@shared/types";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText } from "@shared/components/UnavailableHint";
import BaseItemCard from "./BaseItemCard";
import WeaponDetailsPopover from "@shared/components/popovers/popovers/weapon-details-popover";

/**
 * WeaponCard - Card especializada para weapons.
 */

type WeaponCardProps = {
  item: Weapon;
  isSelected?: boolean;
  onClick?: (item: Weapon) => void;
  /** Por qué no se puede elegir este ítem, si no se puede. */
  unavailableHint?: (item: Weapon) => string | undefined;
};

const WeaponCard = ({ item, isSelected = false, onClick, unavailableHint }: WeaponCardProps) => {
  const hint = unavailableHint?.(item);
  return (
    <CustomPopover
      popover={hint ? <HintText>{hint}</HintText> : <WeaponDetailsPopover item={item} />}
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

export default WeaponCard;
