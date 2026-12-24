import type { Arcane } from "@shared/types";
import CustomPopover from "@shared/components/CustomPopover";
import { InfoTip } from "@shared/components/InfoTip";
import { HintText } from "@shared/components/UnavailableHint";
import ArcaneMount from "./ArcaneMount";

type ArcaneCardProps = {
  item: Arcane;
  isSelected?: boolean;
  /** Se ve, pero no se puede elegir. */
  isDisabled?: boolean;
  hint?: string;
  onClick?: (item: Arcane) => void;
};

/** Un arcano en su engarce. Ocupa el ancho de su contenedor; el tooltip trae el efecto a rango máximo. */
const ArcaneCard = ({ item, isSelected, isDisabled, hint, onClick }: ArcaneCardProps) => (
  <CustomPopover
    placement="right-start"
    maxWidth="none"
    popover={
      <>
        <InfoTip title={item.name} subtitle={`Rank ${item.max_rank}`} lines={item.level_stats?.at(-1)?.stats ?? []} />
        {hint && <HintText>{hint}</HintText>}
      </>
    }
  >
    <button
      type="button"
      className="wf-arcane"
      aria-label={hint ? `${item.name}. ${hint}` : item.name}
      aria-disabled={isDisabled || undefined}
      aria-pressed={isSelected}
      onClick={isDisabled ? undefined : () => onClick?.(item)}
    >
      <ArcaneMount rarity={item.rarity} />
      {item.image && <img src={item.image} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
      <span>{item.name}</span>
      <i className="wf-pips" aria-hidden>{Array.from({ length: item.max_rank }, (_, index) => <i key={index} />)}</i>
    </button>
  </CustomPopover>
);

export default ArcaneCard;
