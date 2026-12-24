import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { isWarframe, type BaseItem, type Mod } from "@shared/types";
import { Registry } from "@shared/data/DataRegistry";
import { useItems } from "@shared/hooks/data/use-items";
import { attacksOf, baseStatGroups } from "@lib/format/base-stats";
import { modsFor, versionsOf } from "@lib/item-versions";
import { toRouteSlug } from "@lib/route-id";
import { FormattedText } from "@lib/presentation/FormattedText";
import BaseStatTable from "@shared/components/items/specs/BaseStatTable";
import ModCard from "@shared/components/items/cards/ModCard";
import AbilityTabs from "./AbilityTabs";
import ItemFacts, { type DetailItem } from "./ItemFacts";

type DetailDomain = DetailItem["domain"];

const CATEGORY: Record<DetailDomain, string> = { warframe: "warframes", weapon: "weapons", companion: "companions" };

/** Las stats base de todos los ataques del ítem. */
const allStats = (item: BaseItem) =>
  attacksOf(item).length > 0 ? attacksOf(item).flatMap((_, index) => baseStatGroups(item, index)) : baseStatGroups(item);

/** El detalle de un ítem de la colección, con el reparto de la pantalla del juego. Valores base, sin build. */
const ItemDetail = ({ item, catalog }: { item: DetailItem; catalog: BaseItem[] }) => {
  const navigate = useNavigate();
  const { data: mods } = useItems("mod");
  const [pointed, setPointed] = useState<BaseItem | null>(null);

  const versions = useMemo(() => versionsOf(item, catalog), [item, catalog]);
  const ownMods = useMemo(() => modsFor(item, mods as Mod[]), [item, mods]);
  const stats = allStats(item);

  // Reemplaza la entrada del historial: Back vuelve a la colección, no a la versión anterior.
  const open = (version: BaseItem) =>
    void navigate(`/equipment/${CATEGORY[item.domain]}/${toRouteSlug(version.name)}`, {
      replace: true,
      state: { uniqueName: version.unique_name },
    });

  const versionList = versions.length > 0 && (
      <section className="wf-versions" aria-label="Versions">
        <h3>Versions</h3>
        <div>
          {versions.map((version) => {
            const isCurrent = version.unique_name === item.unique_name;
            const point = () => setPointed(isCurrent ? null : version);
            return (
              <button
                key={version.unique_name}
                type="button"
                aria-current={isCurrent || undefined}
                onClick={isCurrent ? undefined : () => open(version)}
                onMouseEnter={point}
                onMouseLeave={() => setPointed(null)}
                onFocus={point}
                onBlur={() => setPointed(null)}
              >
                {version.image && <img src={version.image} alt="" />}
                <span>{version.name}</span>
              </button>
            );
          })}
        </div>
      </section>
    );

  return (
    <article className="wf-detail" aria-labelledby="item-name">
      <section className="wf-detail__side">
        <h2 id="item-name">{item.name}</h2>
        <ItemFacts item={item} />
        <p className="wf-detail__text"><FormattedText text={item.description ?? ""} /></p>
        <div className="wf-detail__scroll" tabIndex={0} role="group" aria-label="Stats">
          {stats.length > 0 ? (
            <div className="wf-stats"><BaseStatTable groups={stats} compared={pointed ? allStats(pointed) : undefined} /></div>
          ) : (
            <p className="wf-none">No stats available.</p>
          )}
          {isWarframe(item) && <AbilityTabs warframe={item} />}
        </div>
        {!isWarframe(item) && versionList}
      </section>

      <div className="wf-detail__main">
        {item.image && <img src={item.image} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
        {isWarframe(item) && versionList}
        {ownMods.length > 0 && (
          <section className="wf-shelf" aria-label={item.domain === "companion" ? "Precepts" : "Augments"}>
            <h3>{item.domain === "companion" ? "Precepts" : "Augments"}</h3>
            <div>{ownMods.map((mod) => <ModCard key={mod.unique_name} item={mod} />)}</div>
          </section>
        )}
      </div>
    </article>
  );
};

/** Busca el ítem de la ruta: por su id si se llegó desde la colección, o por el nombre de la URL. */
const ItemDetailView = ({ domain }: { domain: DetailDomain }) => {
  const { uniqueName = "" } = useParams<{ uniqueName: string }>();
  const { state } = useLocation() as { state: { uniqueName?: string } | null };
  const identifier = state?.uniqueName ?? decodeURIComponent(uniqueName);
  const [found, setFound] = useState<{ item?: DetailItem; catalog: BaseItem[] }>();

  useEffect(() => {
    let isCurrent = true;
    void Promise.all([Registry.getItemById<DetailItem>(domain, identifier), Registry.getByDomain(domain)])
      .then(([item, catalog]) => { if (isCurrent) setFound({ item, catalog }); });
    return () => { isCurrent = false; };
  }, [domain, identifier]);

  if (!found) return null;
  if (!found.item) return <p className="wf-none">No se encontró: {uniqueName}</p>;
  return <ItemDetail key={found.item.unique_name} item={found.item} catalog={found.catalog} />;
};

export default ItemDetailView;
