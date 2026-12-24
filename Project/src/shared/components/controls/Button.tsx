import type { ButtonHTMLAttributes } from "react";

/** El botón de acción del juego. */
const Button = (props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) => (
  <button type="button" {...props} className="wf-button" />
);

export default Button;
