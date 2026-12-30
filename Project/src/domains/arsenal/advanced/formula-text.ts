/**
 * Escribe las fórmulas que resolvió el motor. Acá no se calcula ningún resultado: el valor de cada fila
 * viene hecho y la expresión dice con qué se llegó a él.
 */
import { toStatEntries } from "@lib/format/stat-entry";
import { groupStats } from "@lib/format/stat-groups";
import { getPresentationMeta } from "@lib/format/stat-presentation";
import type { EntityBreakdown, FormulaTerm, StatFormula } from "@providers/Ensemble/use-build-breakdown";

/** Un trozo de la expresión: texto suelto, un número que pone una pieza o el valor de otra fila. */
export interface Piece {
  text: string;
  source?: string;
  row?: string;
}

export interface FormulaRow {
  id: string;
  label: string;
  value: string;
  /** Vacía si nada modifica el valor del ítem. */
  expression: Piece[];
}

export interface FormulaSection {
  /** Las stats generales no llevan título, como en el panel. */
  title?: string;
  rows: FormulaRow[];
}

type Unit = ReturnType<typeof getPresentationMeta>["unit"];

/** Hasta dos decimales y sin ceros de relleno. */
const write = (value: number, unit: Unit = ""): string => `${Number(value.toFixed(2))}${unit}`;
const text = (value: string): Piece => ({ text: value });

const MULTISHOT = "WEAPON_ADD_MULTISHOT", FIRE_RATE = "WEAPON_ADD_FIRE_RATE", MAGAZINE = "WEAPON_ADD_MAGAZINE_MAX";
const CRIT_CHANCE = "WEAPON_ADD_CRIT_CHANCE", CRIT_MULT = "WEAPON_ADD_CRIT_MULT";

/** `165% + 30% − 15%`, cada número con su pieza. */
const sum = (terms: FormulaTerm[], unit: Unit, isFirst = true): Piece[] =>
  terms.flatMap(({ amount, source }, index) => {
    const sign = index > 0 || !isFirst ? (amount < 0 ? " − " : " + ") : amount < 0 ? "−" : "";
    return [...(sign ? [text(sign)] : []), { text: write(Math.abs(amount), unit), ...(source ? { source } : {}) }];
  });
const wrap = (pieces: Piece[]): Piece[] => [text("("), ...pieces, text(")")];

function expressionOf(stat: StatFormula, stats: StatFormula[]): Piece[] {
  const { unit } = getPresentationMeta(stat.attribute);
  const termsOf = (bucket: FormulaTerm["bucket"]) => stat.terms.filter((term) => term.bucket === bucket);
  const shares = termsOf("share"), baseFlat = termsOf("base_flat"), percents = termsOf("mods_add_pct");
  const flat = termsOf("total_flat"), factors = termsOf("multiplicative");
  const pools = stat.scaledBy
    .map((id) => stats.find(({ attribute }) => attribute === id)!)
    .filter(({ base, value }) => value !== base);
  if (stat.terms.length + pools.length === 0) return [];

  // La base: lo que trae el ítem más lo que se le suma antes del porcentaje.
  let isSum = false;
  let pieces: Piece[] = stat.base !== 0 || shares.length + baseFlat.length + flat.length === 0 ? [text(write(stat.base, unit))] : [];
  if (shares.length > 0) {
    const whole = stats.filter(({ scaledBy }) => scaledBy.length > 0).reduce((total, { base }) => total + base, 0);
    const added = sum(shares, "%");
    isSum = pieces.length > 0;
    pieces = [...pieces, ...(isSum ? [text(" + ")] : []), text(`${write(whole)} × `), ...(shares.length > 1 ? wrap(added) : added)];
  }
  if (baseFlat.length > 0) {
    pieces = [...pieces, ...sum(baseFlat, unit, pieces.length === 0)];
    isSum = pieces.length > 1;
  }
  if (percents.length > 0) {
    pieces = [...(isSum ? wrap(pieces) : pieces), text(" × "), ...wrap([text("1"), ...sum(percents, "%", false)])];
    isSum = false;
  }
  if (flat.length > 0) {
    pieces = [...pieces, ...sum(flat, unit, pieces.length === 0)];
    isSum = pieces.length > 1;
  }
  if (isSum && factors.length + pools.length > 0) pieces = wrap(pieces);
  for (const { amount, source } of factors) pieces.push(text(" × "), { text: write(amount, "x"), ...(source ? { source } : {}) });
  for (const { attribute, base, value } of pools) pieces.push(text(" × "), { text: write(value / base, "x"), row: attribute });
  return pieces;
}

/** Las filas de una pieza, repartidas como el panel de stats. Un arma suma al final cómo se llega a su DPS. */
export function sectionsOf({ stats, path }: EntityBreakdown): FormulaSection[] {
  const entries = toStatEntries(stats.map(({ attribute, value }) => ({ id: attribute, value, ...getPresentationMeta(attribute) })));
  const rowOf = (stat: StatFormula, label: string): FormulaRow => ({
    id: stat.attribute,
    label: label.toLowerCase(),
    value: write(stat.value, getPresentationMeta(stat.attribute).unit),
    expression: expressionOf(stat, stats),
  });
  const types = stats.filter(({ scaledBy }) => scaledBy.length > 0);
  const groups: FormulaSection[] = groupStats(entries).map(({ title, rows }) => ({
    title,
    rows: rows.map(({ key, label }) => rowOf(stats.find(({ attribute }) => attribute === key)!, label)),
  }));
  if (!path) return groups;

  const refTo = (attribute: string): Piece => {
    const stat = stats.find((candidate) => candidate.attribute === attribute);
    return stat ? { text: write(stat.value, getPresentationMeta(attribute).unit), row: attribute } : text("1");
  };
  const total: Piece = { text: write(path.total), row: "total" };
  const shot: Piece = { text: write(path.averageShot), row: "shot" };
  groups.find(({ title }) => title === "Damage")?.rows.push({
    id: "total", label: "total", value: write(path.total),
    expression: types.flatMap(({ attribute }, index) => [...(index ? [text(" + ")] : []), refTo(attribute)]),
  });
  const travel: FormulaRow[] = [
    {
      id: "average-crit", label: "average critical", value: write(path.averageCrit, "x"),
      expression: [text("1 + "), refTo(CRIT_CHANCE), text(" × ("), refTo(CRIT_MULT), text(" − 1)")],
    },
    {
      id: "shot", label: path.gun ? "average shot" : "average hit", value: write(path.averageShot),
      expression: [total, text(" × "), { text: write(path.averageCrit, "x"), row: "average-crit" }, ...(path.gun ? [text(" × "), refTo(MULTISHOT)] : [])],
    },
  ];
  if (path.gun) {
    const { burst, sustained, reloadTime, cadence } = path.gun;
    // Con carga o recarga entre disparos, lo que multiplica no es la cadencia del arsenal.
    const charged = cadence.chargeTime > 0 || cadence.wait === "reload";
    const rate = (): Piece => (charged ? { text: write(cadence.shotsPerSecond), row: "shot-rate" } : refTo(FIRE_RATE));
    if (charged) {
      const charge = cadence.chargeTime ? [`${write(cadence.chargeTime, "s")} charge`] : [];
      travel.push({
        id: "shot-rate", label: "shots per second", value: write(cadence.shotsPerSecond),
        expression: cadence.wait === "fire-rate"
          ? [text(`1 / (${charge.join("")} + 1 / `), refTo(FIRE_RATE), text(")")]
          : [text(`1 / (${[...charge, ...(cadence.wait === "reload" ? [`${write(reloadTime, "s")} reload`] : [])].join(" + ")})`)],
      });
    }
    travel.push(
      { id: "burst", label: "burst DPS", value: write(burst), expression: [shot, text(" × "), rate()] },
      {
        id: "sustained", label: "sustained DPS", value: write(sustained),
        expression: cadence.wait === "reload"
          ? [shot, text(" × "), rate()]
          : [shot, text(" × "), refTo(MAGAZINE), text(" / ("), refTo(MAGAZINE), text(" / "), rate(), text(` + ${write(reloadTime, "s")} reload)`)],
      },
    );
  }
  return [...groups, { title: "DPS", rows: travel }];
}
