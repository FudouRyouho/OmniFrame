import { useEffect, useState } from "react";
import type { BaseItem } from "@shared/types";
import { getDamageTypeIconPath } from "@shared/types";
import { attacksOf, baseStatGroups } from "@lib/format/base-stats";

/** El tooltip de un ítem: sus stats base. Tab pasa al ataque siguiente, como en el juego. */
export const ItemTip = ({ item }: { item: BaseItem }) => {
  const attacks = attacksOf(item).length;
  const [attack, setAttack] = useState(0);

  useEffect(() => {
    if (attacks < 2) return;
    const nextAttack = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.shiftKey) return;
      // Con el foco en una carta, después del último ataque Tab sigue de largo: si no, no se podría salir.
      if (attack === attacks - 1 && document.activeElement?.closest(".wf-tile")) return;
      event.preventDefault();
      setAttack((attack + 1) % attacks);
    };
    window.addEventListener("keydown", nextAttack);
    return () => window.removeEventListener("keydown", nextAttack);
  }, [attack, attacks]);

  const groups = baseStatGroups(item, attack);

  return (
    <div className="wf-tip">
      <header>
        <h3>{item.name}</h3>
        {attacks > 1 && (
          <span className="wf-tip__attacks" role="img" aria-label={`Ataque ${attack + 1} de ${attacks}`}>
            {Array.from({ length: attacks }, (_, index) => <i key={index} data-on={index === attack || undefined} />)}
            <kbd>Tab</kbd>
          </span>
        )}
      </header>
      {groups.length === 0 && <p className="wf-tip__text">No stats available.</p>}
      <div className="wf-stats">
        {groups.map(({ title, rows }, index) => (
          <div key={index}>
            {title && <h3>{title}</h3>}
            <dl>
              {rows.map(({ label, value, damageType }) => {
                const icon = damageType && getDamageTypeIconPath(damageType, "colored");
                return (
                  <div key={label}>
                    <dt>{icon && <img src={icon} alt="" />}{label}</dt>
                    <dd>{value}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}
      </div>
    </div>
  );
};
