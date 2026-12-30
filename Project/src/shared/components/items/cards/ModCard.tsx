import classNames from "classnames";
import type { Mod } from "@shared/types";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText, NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { FormattedText } from "@lib/presentation/FormattedText";
import { categoryOf } from "@lib/i18n/category-icons";
import { maskIcon } from "@lib/image-url";
import { modDrain, modEmblem, modFrame, modSet, polarityFit, polarityGlyph, setEmblemPath, statLines } from "@lib/mod-card";

type ModCardFaceProps = {
  mod: Mod;
  isExpanded?: boolean;
  /** El motor no lo modela: pierde el color y lleva el sello. */
  isNotImplemented?: boolean;
  /** El motor computa sólo parte de sus efectos. */
  isPartial?: boolean;
  /** Montada en un slot: lleva el sello de abajo y su costo depende de la polaridad del slot. */
  isMounted?: boolean;
  slotPolarity?: string | null;
};

/** La carta tal como la dibuja el juego, contraída o expandida. No maneja eventos. */
export const ModCardFace = ({ mod, isExpanded = false, isNotImplemented = false, isPartial = false, isMounted = false, slotPolarity }: ModCardFaceProps) => {
  const set = modSet(mod);
  const emblem = modEmblem(mod);
  const glyph = polarityGlyph(mod.polarity);
  const rank = mod.stats.rank ?? 0;

  return (
    <div
      className="omni-mod"
      data-frame={modFrame(mod)}
      data-expanded={isExpanded || undefined}
      data-not-implemented={isNotImplemented || undefined}
    >
      <div className="omni-mod__body">
        <div className="omni-mod__art">{mod.image && <img src={mod.image} alt="" loading="lazy" />}</div>
        <div className="omni-mod__text">
          <p className="omni-mod__name">{mod.name}</p>
          {isExpanded &&
            statLines(mod).map((line, index) =>
              line === null ? <hr key={index} /> : <p key={index}><FormattedText text={line} showLabel={false} /></p>,
            )}
        </div>
      </div>
      {isExpanded && mod.compat_name && <p className="omni-mod__tab">{mod.compat_name}</p>}
      {isExpanded && <><i className="omni-mod__light" /><i className="omni-mod__light" /></>}
      <i className="omni-mod__frame-top" />
      <i className="omni-mod__frame-bottom" />
      {set && <img className="omni-mod__set" src={setEmblemPath(set)} alt="" />}
      {!set && emblem && <i className="omni-mod__emblem" data-emblem={emblem} style={maskIcon(categoryOf(emblem).icon)} />}
      <p className="omni-mod__drain" data-fit={polarityFit(mod, slotPolarity)}>
        <svg viewBox="0 0 54 24" aria-hidden><path d="M53 1H12L1 12l11 11h41" /></svg>
        {modDrain(mod, slotPolarity)}
        {glyph && <i className="omni-mod__polarity">{glyph}</i>}
      </p>
      {isNotImplemented || isPartial
        ? <p className="omni-mod__seal">{isNotImplemented ? NOT_IMPLEMENTED : "Parcial"}</p>
        : <div className="omni-mod__rank">{Array.from({ length: rank }, (_, index) => <i key={index} />)}</div>}
      {isMounted && (
        <svg className="omni-mod__stud" viewBox="0 0 26 28" aria-hidden>
          <path d="M13 1 25 8V20L13 27 1 20V8Z" />
          <circle cx="13" cy="14" r="5.5" />
        </svg>
      )}
    </div>
  );
};

type ModCardProps = {
  item: Mod;
  isSelected?: boolean;
  /** Se ve y se expande, pero no se puede elegir. */
  isDisabled?: boolean;
  isNotImplemented?: boolean;
  isPartial?: boolean;
  isMounted?: boolean;
  slotPolarity?: string | null;
  /** Aclaración que acompaña a la carta expandida. */
  hint?: string;
  onClick?: (item: Mod) => void;
};

/** La carta expandida se abre centrada sobre la contraída, sin salirse de la pantalla. */
const OVER_CARD = {
  modifiers: [
    { name: "flip", enabled: false },
    { name: "preventOverflow", options: { altAxis: true, tether: false, padding: 8 } },
  ],
};

/** Carta de mod: contraída ocupa el ancho de su contenedor; al pasar el mouse o enfocarla, se expande. */
const ModCard = ({ item, isSelected, isDisabled, isNotImplemented, isPartial, isMounted, slotPolarity, hint, onClick }: ModCardProps) => (
  <CustomPopover
    placement="top"
    maxWidth="none"
    offset={({ popper, reference }) => [0, -(popper.height + reference.height) / 2]}
    popperOptions={OVER_CARD}
    popover={
      <div className="omni-mod-popover">
        <ModCardFace mod={item} isExpanded slotPolarity={slotPolarity} />
        {hint && <HintText>{hint}</HintText>}
      </div>
    }
  >
    <button
      type="button"
      className={classNames("omni-mod-cell", isDisabled && "is-disabled")}
      aria-label={hint ? `${item.name}. ${hint}` : item.name}
      aria-disabled={isDisabled || undefined}
      aria-pressed={isSelected}
      onClick={isDisabled ? undefined : () => onClick?.(item)}
    >
      <ModCardFace mod={item} isNotImplemented={isNotImplemented} isPartial={isPartial} isMounted={isMounted} slotPolarity={slotPolarity} />
    </button>
  </CustomPopover>
);

export default ModCard;
