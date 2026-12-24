/** Texto de un efecto de shard con el valor de su variante. */
export const resolveStatLabel = (label: string, value: [number, number], isTauforged: boolean): string =>
  label.replace("|val1|", String(value[isTauforged ? 1 : 0]));
