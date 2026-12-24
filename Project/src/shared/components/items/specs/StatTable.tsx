import type { StatEntry } from "@lib/format/stat-entry";
import { groupStats } from "@lib/format/stat-groups";

interface StatTableProps {
  stats: StatEntry[];
  /** Cómo quedarían con otro cambio: las que difieren muestran los dos valores. */
  preview?: StatEntry[];
}

const ABSENT = "0";
const valuesOf = (stats: StatEntry[]) => new Map(stats.map(({ key, value }) => [key, value]));

/** Las stats en el orden y los grupos del juego. */
const StatTable = ({ stats, preview }: StatTableProps) => {
  const current = valuesOf(stats);
  const next = preview && valuesOf(preview);
  const added = preview?.filter(({ key }) => !current.has(key)) ?? [];

  return (
    <section className="wf-stats" aria-label="Stats" tabIndex={0}>
      {groupStats([...stats, ...added]).map(({ title, rows }) => (
        <div key={title ?? "general"}>
          {title && <h3>{title}</h3>}
          <dl>
            {rows.map(({ key, label }) => {
              const value = current.get(key) ?? ABSENT;
              const changed = next && (next.get(key) ?? ABSENT);
              return (
                <div key={key}>
                  <dt>{label.toLowerCase()}</dt>
                  <dd>{value}{changed !== undefined && changed !== value && <span className="wf-stats__next">{changed}</span>}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      ))}
    </section>
  );
};

export default StatTable;
