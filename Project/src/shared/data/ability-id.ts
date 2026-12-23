/** El override cuelga las habilidades de warframe de una ruta común; DE, de cada warframe (#101). */
export const toOverrideAbilityId = (uniqueName: string): string =>
  `/Lotus/Powersuits/PowersuitAbilities/${uniqueName.split('/').pop()}`;
