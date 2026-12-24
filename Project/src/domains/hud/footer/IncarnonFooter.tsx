import Button from "@shared/components/controls/Button";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";

/** En la app toda arma compatible tiene su Incarnon puesto: desinstalarlo todavía no existe. */
const IncarnonFooter = () => (
  <UnavailableHint hint={NOT_IMPLEMENTED}><Button disabled>Remove Incarnon</Button></UnavailableHint>
);

export default IncarnonFooter;
