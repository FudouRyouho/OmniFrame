import { useId } from "react";

const ARC = "M98 466C108 250 246 124 430 124s322 126 332 342";
const FEET = [230, 430, 630];
const PINS = [[208, 102], [430, 38], [652, 102]];

/** El engarce de un arcano, calcado de la captura `upgrade.arcanes.png`. El metal sale de su rareza. */
const ArcaneMount = ({ rarity }: { rarity: string | null }) => {
  const id = useId();
  const metal = `url(#${id})`;

  return (
    <svg className="wf-arcane__mount" data-metal={rarity?.toLowerCase() ?? "common"} viewBox="30 30 800 510" aria-hidden>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="var(--m1)" />
          <stop offset=".45" stopColor="var(--m2)" />
          <stop offset="1" stopColor="var(--m3)" />
        </linearGradient>
      </defs>
      <path fill="#17140f" stroke="var(--m3)" strokeWidth="8" d="M66 470C76 230 230 92 430 92s354 138 364 378Z" />
      <path fill="none" stroke="var(--m3)" strokeWidth="62" d={ARC} />
      <path fill="none" stroke="var(--m2)" strokeWidth="48" d={ARC} />
      <path fill="none" stroke="var(--m1)" strokeWidth="15" d="M82 440C98 230 240 108 430 108s332 122 348 332M114 440C128 262 258 141 430 141s302 121 316 299" />
      <path fill="#2b2a29" stroke="var(--m2)" strokeWidth="7" d="M150 402H278L372 462H150ZM710 402H582L488 462H710Z" />
      <circle cx="430" cy="290" r="128" fill="#26262a" stroke="#0c0b0c" strokeWidth="12" />
      <path fill={metal} stroke="var(--m3)" strokeWidth="5" d="M38 338l28 12v50l54 24v52l-34 14-48-22ZM822 338l-28 12v50l-54 24v52l34 14 48-22Z" />
      <path fill="var(--m2)" stroke="var(--m3)" strokeWidth="5" d="M112 458H748V488H112Z" />
      {FEET.map((x) => (
        <path key={x} fill={metal} stroke="var(--m3)" strokeWidth="5" d={`M${x - 62} 462h36l14-28h24l14 28h36l-32 40-12 26h-36l-12-26Z`} />
      ))}
      {PINS.map(([x, y]) => (
        <g key={x} stroke="var(--m3)">
          <path fill={metal} strokeWidth="6" d={`M${x - 30} ${y + 14}q0-14 12-14h36q12 0 12 14v88q0 40-30 40t-30-40Z`} />
          <rect x={x - 12} y={y + 62} width="24" height="70" rx="12" fill="#eef3f6" strokeWidth="5" />
        </g>
      ))}
    </svg>
  );
};

export default ArcaneMount;
