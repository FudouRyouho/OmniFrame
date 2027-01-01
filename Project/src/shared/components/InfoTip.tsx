import type { ReactNode } from "react";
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
  /** Un estado del ítem, antes del texto: «Active», por qué no se puede usar… */
  note?: string;
  lines: string[];
  /** Lines under a rule, each marked with a diamond. */
  details?: string[];
  /** Lo que va debajo del texto, como una tabla de stats. */
  children?: ReactNode;
}

/** El tooltip del juego: un nombre y su texto. */
export const InfoTip = ({ title, subtitle, note, lines, details = [], children }: InfoTipProps) => (
  <div className="wf-tip">
    <header>
      {subtitle && <p>{subtitle}</p>}
      <h3>{title}</h3>
    </header>
    <div className="wf-tip__text">
      {note && <p className="wf-tip__note">{note}</p>}
      {lines.flatMap(cleanLines).map((line, index) => <p key={index}><FormattedText text={line} /></p>)}
    </div>
    {details.length > 0 && (
      <ul className="wf-tip__details">
        {details.flatMap(cleanLines).map((line, index) => <li key={index}><FormattedText text={line} /></li>)}
      </ul>
    )}
    {children}
  </div>
);
