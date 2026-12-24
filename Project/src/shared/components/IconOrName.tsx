import { useState } from "react";
import TintedIcon from "./TintedIcon";

/** El icono o, si falta la imagen, el nombre: una máscara sin imagen no dibuja nada ni avisa. */
const IconOrName = ({ src, name }: { src?: string; name: string }) => {
  const [failedSrc, setFailedSrc] = useState<string>();

  if (!src || failedSrc === src) return <small>{name}</small>;
  return (
    <>
      <TintedIcon src={src} />
      <img hidden src={src} alt="" onError={() => setFailedSrc(src)} />
    </>
  );
};

export default IconOrName;
