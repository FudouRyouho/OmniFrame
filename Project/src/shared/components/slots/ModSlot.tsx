import { useId } from "react";
import { categoryOf } from "@lib/i18n/category-icons";
import { maskIcon } from "@lib/image-url";
import { polarityGlyph, type ModEmblem } from "@lib/mod-card";

type ModSlotProps = {
  emblem?: ModEmblem;
  polarity?: string | null;
  isSelected?: boolean;
  /** Nombre del slot, para el que no tiene ícono propio. */
  label?: string;
};

/** Contorno del vidrio, calcado de la captura `arsenal-upgrade.emply.png`. */
const GLASS = "M92 48H880Q884 48 884 52V252L890 268V345C890 372 850 392 818 404L744 449H664L660 446H312L308 449H228L154 404C122 392 82 372 82 345V268L88 252V52Q88 48 92 48Z";
/** Refleja una pieza sobre el eje vertical del slot. */
const MIRROR = "matrix(-1 0 0 1 972 0)";

/** Slot de mod vacío. Ocupa el ancho de su contenedor, con las mismas medidas que la carta contraída. */
const ModSlot = ({ emblem, polarity, isSelected = false, label }: ModSlotProps) => {
  const id = useId();
  const glyph = polarityGlyph(polarity);
  const sidePieces = (
    <>
      <path fill="#30343a" d="M72 72 82 66 92 72V88L96 92V152L90 158V176L80 182 72 174Z" />
      <path fill={`url(#${id}-metal)`} d="M78 78H90L94 94 107 108V134L93 152 89 170H78Z" />
      <path fill="none" stroke="#dfe3e6" strokeOpacity=".7" strokeWidth="2.5" d="M90 78 94 94 107 108V134L93 152 89 170" />
      <path fill="#30343a" d="M154 406 176 400 246 452 236 464H188L160 436Z" />
      <path fill={`url(#${id}-metal)`} d="M158 404H210L250 448H212L186 424Z" />
      <path fill="#848a90" d="M164 418 178 424 210 454 192 458 168 434Z" />
      <path fill="none" stroke="#dfe3e6" strokeOpacity=".75" strokeWidth="2.5" d="M158 404H210L250 448" />
    </>
  );

  return (
    <div className="omni-slot" data-selected={isSelected || undefined}>
      <svg viewBox="4 4 943 525" aria-hidden>
        <defs>
          <linearGradient id={`${id}-glass`} x2="0" y2="1">
            <stop stopColor="#cfd4da" stopOpacity=".16" />
            <stop offset=".16" stopColor="#aeb4bd" stopOpacity=".05" />
            <stop offset=".6" stopColor="#aeb4bd" stopOpacity=".06" />
            <stop offset="1" stopColor="#dfe3ea" stopOpacity=".46" />
          </linearGradient>
          <linearGradient id={`${id}-metal`} x2="0" y2="1">
            <stop stopColor="#c3c8cc" />
            <stop offset="1" stopColor="#7b8187" />
          </linearGradient>
        </defs>
        <path className="omni-slot__glass" fill={`url(#${id}-glass)`} d={GLASS} />
        {glyph && <path className="omni-slot__tag" d="M884 78H768L731 114V122L768 158H884" />}
        {emblem === "aura" && <path className="omni-slot__tag" d="M384 52V84L474 158Q485 166 496 158L586 84V52" />}
        {sidePieces}
        <g transform={MIRROR}>{sidePieces}</g>
        <path fill="#30343a" d="M72 72 82 66 92 72V88L96 92V152L90 158V176L80 182 72 174Z" />
        <path fill={`url(#${id}-metal)`} d="M78 78H90L94 94 107 108V134L93 152 89 170H78Z" />
        <path fill="none" stroke="#dfe3e6" strokeOpacity=".7" strokeWidth="2.5" d="M90 78 94 94 107 108V134L93 152 89 170" />
        <path fill="#30343a" d="M154 406 176 400 246 452 236 464H188L160 436Z" />
        <path fill={`url(#${id}-metal)`} d="M158 404H210L250 448H212L186 424Z" />
        <path fill="#848a90" d="M164 418 178 424 210 454 192 458 168 434Z" />
        <path fill="none" stroke="#dfe3e6" strokeOpacity=".75" strokeWidth="2.5" d="M158 404H210L250 448" />
        <path fill="#30343a" d="M330 46 344 30H378L390 24H582L594 30H628L642 46 610 54H362Z" />
        <path fill={`url(#${id}-metal)`} d="M372 54 398 48 410 36H562L574 48 600 54 560 62H412Z" />
        <path fill="none" stroke="#eef1f3" strokeOpacity=".85" strokeWidth="3" d="M352 48H398L410 37H562L574 48H620" />
        <path fill="#30343a" d="M366 456 380 446H592L606 456 594 468H378Z" />
        <path fill={`url(#${id}-metal)`} d="M388 434H584L604 452H368Z" />
        <path fill="none" stroke="#e4e8ea" strokeOpacity=".7" strokeWidth="2.5" d="M368 452 388 434H584L604 452" />
      </svg>
      {glyph && <i className="omni-slot__polarity">{glyph}</i>}
      {emblem && <i className="omni-slot__emblem" data-emblem={emblem} style={maskIcon(categoryOf(emblem).icon)} />}
      {label && <span className="omni-slot__label">{label}</span>}
    </div>
  );
};

export default ModSlot;
