import type { StatEntry } from "@lib/format/stat-entry";
import { groupStats } from "@lib/format/stat-groups";

/** Las stats en el orden y los grupos del juego. */
const StatTable = ({ stats }: { stats: StatEntry[] }) => (
  <section className="wf-stats" aria-label="Stats" tabIndex={0}>
    {groupStats(stats).map(({ title, rows }) => (
      <div key={title ?? "general"}>
        {title && <h3>{title}</h3>}
        <dl>
          {rows.map(({ key, label, value }) => (
            <div key={key}>
              <dt>{label.toLowerCase()}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    ))}
  </section>
);

export default StatTable;
