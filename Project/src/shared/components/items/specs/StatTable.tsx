import CustomPopover from "@shared/components/CustomPopover";
import { InfoTip } from "@shared/components/InfoTip";
import { statIcon, type StatEntry } from "@lib/format/stat-entry";
import { groupStats } from "@lib/format/stat-groups";
import { searchFor } from "@lib/format/stat-search";

interface StatTableProps {
  stats: StatEntry[];
  /** Cómo quedarían con otro cambio: las que difieren muestran los dos valores. */
  preview?: StatEntry[];
  /** Con esto, el nombre de cada stat busca los mods que la tocan. */
  onSearch?: (words: string) => void;
}


const ABSENT = "0";
const valuesOf = (stats: StatEntry[]) => new Map(stats.map(({ key, value }) => [key, value]));

/** Las stats en el orden y los grupos del juego. */
const StatTable = ({ stats, preview, onSearch }: StatTableProps) => {
  const current = valuesOf(stats);
  const next = preview && valuesOf(preview);
  const added = preview?.filter(({ key }) => !current.has(key)) ?? [];

  return (
    <section className="wf-stats" aria-label="Stats" tabIndex={0}>
      {groupStats([...stats, ...added]).map(({ title, rows }) => (
        <div key={title ?? "general"}>
          {title && <h3>{title}</h3>}
          <dl>
            {rows.map(({ key, label, tip }) => {
              const value = current.get(key) ?? ABSENT;
              const changed = next && (next.get(key) ?? ABSENT);
              const icon = statIcon(key);
              const words = onSearch && searchFor(key);
              const name = (
                <>
                  {icon && <img src={icon} alt="" />}
                  <span>{label.toLowerCase()}</span>
                  {tip && tip.details.length > 0 && <i className="wf-stats__more" aria-hidden="true">◆</i>}
                </>
              );
              const control = words
                ? <button type="button" onClick={() => onSearch(words)}>{name}</button>
                : tip ? <span tabIndex={0}>{name}</span> : name;
              return (
                <div key={key}>
                  <dt>
                    {tip ? (
                      <CustomPopover popover={<InfoTip title={label} lines={tip.text} details={tip.details} />} maxWidth="none">
                        {control as React.ReactElement}
                      </CustomPopover>
                    ) : control}
                  </dt>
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
