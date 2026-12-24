import { maskIcon } from "@lib/image-url";

/** Un icono blanco del juego, teñido con el color del texto. */
const TintedIcon = ({ src }: { src: string }) => <i className="wf-icon" style={maskIcon(src)} />;

export default TintedIcon;
