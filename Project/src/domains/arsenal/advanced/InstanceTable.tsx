import { IconDamageType } from "@lib/presentation";
import type { InstanceRow } from "./instance-rows";
import { instanceTotals } from "./instance-rows";

const whole = (value: number) => Math.round(value).toLocaleString("en-US");

export default function InstanceTable({ rows }: { rows: InstanceRow[] }) {
  return (
    <>
      <h4>Damage Instances</h4>
      <table className="wf-inst">
        <thead>
          <tr><th scope="col">Instance</th><th scope="col">Damage</th><th scope="col">Total</th><th scope="col">Critical</th><th scope="col">Status / Hit</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" style={{ paddingInlineStart: `${14 + row.depth * 18}px` }}>
                {row.name}
                <small>{[row.from && `from ${row.from}`, row.condition].filter(Boolean).join(" · ") || "Weapon"}</small>
              </th>
              <td>{row.parts.map(([type, value]) => <span key={type}><IconDamageType value={type} size={18} />{whole(value)}</span>)}</td>
              <td>{whole(row.total)}</td>
              <td>{row.crit ? `${Number(row.crit.toFixed(2))}x` : "–"}</td>
              <td>
                {row.statuses.length === 0 ? "–" : row.statuses.map(([type, chance]) => (
                  <span key={type}><IconDamageType value={type} size={18} />{Math.round(chance)}%</span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="wf-inst-sum">Without triggered rows: {instanceTotals(rows).map(([label, total]) => <span key={label}>{label} <b>{whole(total)}</b></span>)}</p>
    </>
  );
}
