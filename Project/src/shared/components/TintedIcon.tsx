import type { CSSProperties } from "react";

/** Un icono blanco del juego, teñido con el color del texto. */
const TintedIcon = ({ src }: { src: string }) => (
  <i className="wf-icon" style={{ "--icon": `url("${encodeURI(src)}")` } as CSSProperties} />
);

export default TintedIcon;
