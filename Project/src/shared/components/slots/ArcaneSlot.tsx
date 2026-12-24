import { useId } from "react";

/** Slot de arcano vacío, calcado de la captura `arsenal-upgrade.emply.png`. */
const ArcaneSlot = ({ label }: { label: string }) => {
  const id = useId();
  const side = (
    <>
      <path d="M72 295 130 197 150 205 132 260 98 286Z" />
      <path d="M82 412H155L208 466H150ZM168 500 205 520H262L280 492H262L240 512H212L190 492Z" />
    </>
  );

  return (
    <>
      <svg className="wf-arcane__mount" viewBox="30 30 812 510" aria-hidden>
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor="#cfd4da" stopOpacity=".1" />
            <stop offset=".55" stopColor="#aeb4bd" stopOpacity=".07" />
            <stop offset="1" stopColor="#dfe3ea" stopOpacity=".5" />
          </linearGradient>
        </defs>
        <path className="wf-arcane__glass" fill={`url(#${id})`} d="M182 155V98Q182 78 202 78H232Q250 78 260 100L372 60H500L618 100Q628 78 646 78H676Q696 78 696 98V155L806 295 824 385 648 520H620L556 456H318L250 520H222L50 385 68 295Z" />
        <g fill="#a9afb5">
          {side}
          <g transform="matrix(-1 0 0 1 874 0)">{side}</g>
          <path d="M364 48H506L486 78H470L462 98H414L404 78H384ZM310 440H562V460H296Z" />
        </g>
      </svg>
      <span>{label}</span>
    </>
  );
};

export default ArcaneSlot;
