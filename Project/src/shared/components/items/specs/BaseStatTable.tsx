import { getDamageTypeIconPath } from "@shared/types";
import type { BaseStatGroup } from "@lib/format/base-stats";

const ABSENT = "–";

interface BaseStatTableProps {
  groups: BaseStatGroup[];
  /** Los de otra versión del ítem: donde difieren se ven los dos valores. */
  compared?: BaseStatGroup[];
}

/** Las stats base de un ítem o de una habilidad, con los títulos de cada grupo. */
const BaseStatTable = ({ groups, compared }: BaseStatTableProps) => (
  <>
    {groups.map(({ title, rows }, index) => {
      const others = compared?.[index]?.rows ?? [];
      const added = others.filter(({ label }) => !rows.some((row) => row.label === label));
      return (
        <div key={index}>
          {title && <h3>{title}</h3>}
          <dl>
            {[...rows, ...added.map((row) => ({ ...row, value: ABSENT }))].map(({ label, value, damageTypes = [] }, position) => {
              // Un título puede repetirse en el grupo: primero vale el de la misma posición.
              const twin = others[position]?.label === label ? others[position] : others.find((row) => row.label === label);
              const other = compared && (twin?.value ?? ABSENT);
              return (
                <div key={`${label}-${position}`}>
                  <dt>
                    {damageTypes.map((type) => {
                      const icon = getDamageTypeIconPath(type, "colored");
                      return icon && <img key={type} src={icon} alt="" />;
                    })}
                    {label}
                  </dt>
                  <dd>{value}{other !== undefined && other !== value && <span className="wf-stats__next">{other}</span>}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      );
    })}
  </>
);

export default BaseStatTable;
