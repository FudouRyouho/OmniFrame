import { FormattedText } from "@lib/presentation/FormattedText";

/** Quita las marcas del juego que no son tipos de daño: `<ENERGY>`, `**negrita**` y los saltos. */
const cleanLines = (text: string): string[] =>
  text
    .split(/<br>|\\n|\n/i)
    .map((line) => line.replace(/<(?!DT_)\w+>|\*\*/g, "").trim())
    .filter(Boolean);

interface InfoTipProps {
  title: string;
  subtitle?: string;
  lines: string[];
}

/** El tooltip del juego: un nombre y su texto. */
export const InfoTip = ({ title, subtitle, lines }: InfoTipProps) => (
  <div className="wf-tip">
    <header>
      {subtitle && <p>{subtitle}</p>}
      <h3>{title}</h3>
    </header>
    <div className="wf-tip__text">
      {lines.flatMap(cleanLines).map((line, index) => <p key={index}><FormattedText text={line} /></p>)}
    </div>
  </div>
);
