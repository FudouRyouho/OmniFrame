import { useNavigate } from "react-router";
import { useShell } from "@providers/Shell/shell-context";
import Button from "@shared/components/controls/Button";
import AdvancedFooter from "./AdvancedFooter";
import IncarnonFooter from "./IncarnonFooter";
import ItemsDetailsFooter from "./ItemsDetailsFooter";
import ShardsFooter from "./ShardsFooter";
import UpgradeFooter from "./UpgradeFooter";

/** El pie de todas las pantallas: las acciones de la vista, según su `footerKind`, y Back. */
const HubFooter = () => {
  const navigate = useNavigate();
  const { zone, footerKind } = useShell();

  // No mostrar en la ruta raíz
  if (zone === "home") return null;

  return (
    <footer className="wf-footer">
      {footerKind === "item-details" && <ItemsDetailsFooter />}
      {footerKind === "arsenal" && <Button onClick={() => navigate("/arsenal/advanced")}>Advanced</Button>}
      {footerKind === "advanced" && <AdvancedFooter />}
      {footerKind === "upgrade" && <UpgradeFooter />}
      {footerKind === "archon-shards" && <ShardsFooter />}
      {footerKind === "incarnon" && <IncarnonFooter />}
      <Button onClick={() => navigate(-1)}>Back</Button>
    </footer>
  );
};

export default HubFooter;
