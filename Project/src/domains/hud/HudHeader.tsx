import { useState } from "react";
import { useMenu } from "@providers/Menu/menu-context";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { useViewModel } from "@providers/Ensemble/use-view-model";
import { useShell, type TitlePart } from "@providers/Shell/shell-context";
import { countActiveChannels } from "@shared/view-model";

const CHANNELS = [
  { key: "warframe", label: "Warframe" },
  { key: "primary", label: "Primary" },
  { key: "secondary", label: "Secondary" },
  { key: "melee", label: "Melee" },
] as const;

/**
 * HudHeader — el encabezado de todas las pantallas: avatar que abre el menú (Esc) y título.
 * El panel del loadout sale con el mouse encima del avatar y queda abierto con el menú.
 */
const HudHeader = () => {
  const { toggle, isOpen } = useMenu();
  const { zone, view, title } = useShell();
  const { entities } = useViewModel();
  const equipped = useEquippedItems();
  const [isOver, setIsOver] = useState(false);

  const text = (part?: TitlePart) => (typeof part === "object" ? equipped[part.channel]?.name : part);
  const [section, item] = [text(title.section), text(title.item)].filter(Boolean);
  const active = countActiveChannels(entities);
  const isPlain = zone === "arsenal" && !view;

  return (
    <header className="wf-header" data-plain={isPlain || undefined}>
      {(isOpen || isOver) && (
        <section className="wf-loadout" aria-label="Loadout activo">
          <p>
            User
            <small>{active > 0 ? `${active} de ${CHANNELS.length} canales` : "Sin loadout activo"}</small>
          </p>
          {isOpen && (
            <ul>
              {CHANNELS.map(({ key, label }) => (
                <li key={key} className="truncate">{equipped[key]?.name ?? `${label}: vacío`}</li>
              ))}
            </ul>
          )}
        </section>
      )}
      <button
        type="button"
        className="wf-avatar"
        aria-label="Abrir menú (Esc)"
        aria-expanded={isOpen}
        onClick={toggle}
        onMouseEnter={() => setIsOver(true)}
        onMouseLeave={() => setIsOver(false)}
      >
        Esc
      </button>
      <h1 className={isPlain ? "sr-only" : "wf-title"}>
        {section}
        {item && <>/<b>{item}</b></>}
      </h1>
    </header>
  );
};

export default HudHeader;
