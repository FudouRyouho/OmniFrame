/**
 * @domain Features / Arsenal
 * @SSoT docs/domains/ui-ux/status.md
 * @status en-desarrollo
 *
 * De dónde sale cada número: a la izquierda las piezas con lo que aportan, a la derecha las fórmulas.
 * Sin slot en la ruta muestra todo lo equipado; con slot, una pieza y todo lo que le llega.
 */
import { useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import type { Warframe } from "@shared/types/warframe";
import CustomPopover from "@shared/components/CustomPopover";
import { InfoTip } from "@shared/components/InfoTip";
import UnavailableHint, { NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { statIcon, toStatEntries } from "@lib/format/stat-entry";
import { getPresentationMeta } from "@lib/format/stat-presentation";
import { useBuildBreakdown, type EntityBreakdown, type SourceContribution } from "@providers/Ensemble/use-build-breakdown";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { sectionsOf, type Piece } from "./formula-text";
import { instanceRows } from "./instance-rows";
import InstanceTable from "./InstanceTable";
import { useSourceInfo } from "./use-source-info";

const slotIdOf = (channel: string) =>
  Object.entries(SLOT_TO_ENSEMBLE_CHANNEL).find(([, candidate]) => candidate === channel)![0];

const statLabel = (attribute: string) =>
  toStatEntries([{ id: attribute, value: 0, ...getPresentationMeta(attribute) }])[0].label.toLowerCase();

const multiplier = (ratio: number | undefined) =>
  ratio === undefined ? "–" : ratio === Infinity ? "All" : `x${Number(ratio.toFixed(2))}`;

export default function AdvancedView() {
  const { category } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const equipped = useEquippedItems();
  const { entities, sources } = useBuildBreakdown(params.get("conditionals") !== "off");
  const infoOf = useSourceInfo(sources);
  const sheet = useRef<HTMLElement>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const [marked, setMarked] = useState<string | null>(null);

  const channel = category && SLOT_TO_ENSEMBLE_CHANNEL[category];
  const only = entities.find(({ slot }) => slot === channel);
  const shown = category ? entities.filter((entity) => entity === only) : entities;
  const weapon = only?.path && only;

  const nameOf = ({ slot, uniqueName }: EntityBreakdown) => equipped[slot]?.name ?? uniqueName.split("/").at(-1)!;
  const sourceName = ({ id }: SourceContribution) => infoOf.get(id)!.name;
  const bearerName = ({ bearer }: SourceContribution) => {
    const entity = entities.find(({ slot }) => slot === bearer);
    return entity ? nameOf(entity) : bearer;
  };
  /** The ability or arcane behind a derived instance, by its `Ability:…` / `Arcane:…` cause. */
  const causeName = (cause: string) => {
    const uniqueName = cause.slice(cause.indexOf(":") + 1);
    const ability = (equipped.warframe as Warframe | undefined)?.abilities?.find((candidate) => candidate.unique_name === uniqueName)?.name;
    const source = sources.find((candidate) => candidate.uniqueName === uniqueName);
    return ability ?? (source && sourceName(source)) ?? uniqueName.split("/").at(-1)!;
  };
  const landsIn = (source: SourceContribution, entity: EntityBreakdown) => source.landsIn.some((place) => place.entity === entity.id);

  if (shown.length === 0) return <p className="wf-advanced__empty">Nothing equipped.</p>;

  /** Lo que se lee al lado de cada pieza: su multiplicador en un arma, y dónde cae en el resto. */
  const effectOf = (source: SourceContribution): string => {
    if (weapon) return multiplier(source.dps[weapon.id]);
    const places = only
      ? source.landsIn.filter(({ entity }) => entity === only.id).map(({ attribute }) => statLabel(attribute))
      : entities.filter((entity) => landsIn(source, entity)).map(nameOf);
    // Lo que el portador le da a otra pieza se nombra por la pieza.
    const elsewhere = entities.filter((entity) => entity !== only && landsIn(source, entity)).map(nameOf);
    const [first, ...rest] = places.length > 0 ? places : elsewhere;
    return first ? `${first}${rest.length > 0 ? ` +${rest.length}` : ""}` : "–";
  };
  const reaches = (source: SourceContribution) =>
    only ? source.bearer === only.slot || landsIn(source, only) || source.dps[only.id] !== undefined : true;

  const openSource = (source: SourceContribution) => {
    if (source.bearer !== channel) void navigate(`/arsenal/advanced/${slotIdOf(source.bearer)}?${params}`);
  };
  const openRow = (id: string) => {
    setMarked(id);
    sheet.current?.querySelector(`[data-row="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: "nearest" });
  };

  const tooltip = (source: SourceContribution, entity?: EntityBreakdown) => (
    <InfoTip
      title={sourceName(source)}
      subtitle={bearerName(source)}
      note={entity?.path ? `${multiplier(source.dps[entity.id])} DPS` : source.landsIn.length === 0 ? NOT_IMPLEMENTED : undefined}
      lines={infoOf.get(source.id)!.lines}
    />
  );
  const point = (id: string) => ({
    onMouseEnter: () => setPointed(id), onMouseLeave: () => setPointed(null),
    onFocus: () => setPointed(id), onBlur: () => setPointed(null),
  });

  const pieceOf = (entity: EntityBreakdown, { text, source: id, row }: Piece, index: number) => {
    if (row) {
      return <button key={index} type="button" className="wf-ref" onClick={() => openRow(`${entity.id}.${row}`)}>{text}</button>;
    }
    const source = id && sources.find((candidate) => candidate.id === id);
    if (!source) return <span key={index}>{text}</span>;
    return (
      <CustomPopover key={index} popover={tooltip(source, entity)} placement="bottom" maxWidth="none">
        <button
          type="button"
          className="wf-term"
          data-same={pointed === source.id || undefined}
          aria-label={`${text}, ${sourceName(source)}`}
          onClick={() => openSource(source)}
          {...point(source.id)}
        >
          {text}
        </button>
      </CustomPopover>
    );
  };

  return (
    <div className="wf-advanced">
      <section className="wf-from" aria-label="Sources" tabIndex={0}>
        <p><span>Source</span><span>{weapon ? "DPS" : "Lands in"}</span></p>
        {entities.map((bearer) => {
          const rows = sources.filter((source) => source.bearer === bearer.slot && reaches(source));
          if (weapon) rows.sort((a, b) => (b.dps[weapon.id] ?? 0) - (a.dps[weapon.id] ?? 0));
          return rows.length > 0 && (
            <div key={bearer.id}>
              <h3>{nameOf(bearer)}</h3>
              <ul>
                {rows.map((source) => {
                  const effect = effectOf(source);
                  return (
                    <li key={source.id}>
                      <CustomPopover popover={tooltip(source, weapon)} maxWidth="none">
                        <button
                          type="button"
                          data-same={pointed === source.id || undefined}
                          data-out={source.landsIn.length === 0 || undefined}
                          onClick={() => openSource(source)}
                          {...point(source.id)}
                        >
                          <span>{sourceName(source)}</span>
                          <b data-dps={weapon ? true : undefined}>{effect}</b>
                        </button>
                      </CustomPopover>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="wf-formulas" aria-label="Formulas" tabIndex={0} ref={sheet}>
        {shown.map((entity) => (
          <article key={entity.id} aria-label={nameOf(entity)}>
            <h3>{nameOf(entity)}</h3>
            {entity.instances && entity.instances.length > 0 && <InstanceTable rows={instanceRows(entity.instances, causeName)} />}
            {sectionsOf(entity).map(({ title, rows }) => (
              <div key={title ?? "general"}>
                {title && <h4>{title}</h4>}
                <dl>
                  {rows.map(({ id, label, value, expression }) => {
                    const icon = statIcon(id);
                    return (
                      <div key={id} data-row={`${entity.id}.${id}`} data-here={marked === `${entity.id}.${id}` || undefined}>
                        <dt>{icon && <img src={icon} alt="" />}{label}</dt>
                        <dd>{value}</dd>
                        <dd>{expression.length > 0 && <>= {expression.map((piece, index) => pieceOf(entity, piece, index))}</>}</dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            ))}
            {entity.assumedStatusTypes !== undefined && (
              <p>Bonuses per Status Type count {entity.assumedStatusTypes}: the damage types of this weapon.</p>
            )}
            <UnavailableHint hint={NOT_IMPLEMENTED}><h4 data-out>{entity.path ? "Target" : "Abilities"}</h4></UnavailableHint>
          </article>
        ))}
      </section>
    </div>
  );
}
