import type { CSSProperties } from "react";

/**
 * @domain Shared / Infrastructure / Images
 */

export const resolveLocalImageUrl = (imageName?: string | null): string | undefined => {
  if (!imageName) return undefined;
  return `/images/${imageName}`;
};

/** El estilo de una pieza que usa la imagen como máscara: el CSS la lee en `--icon`. */
export const maskIcon = (src: string) => ({ "--icon": `url("${encodeURI(src)}")` }) as CSSProperties;

/**
 * Las imágenes de shards viven en `/assets/archon-shard/`, no en `/images/`. La variante tauforjada
 * antepone "Tauforged".
 */
export const archonShardImageUrl = (imageName: string, isTauforged: boolean): string =>
  `/assets/archon-shard/${isTauforged ? "Tauforged" : ""}${imageName}`;

type WithImageFields = {
  image_name?: string | null;
  image?: string | null;
};

/**
 * Puebla `image` desde `image_name`. Es el único productor de ese campo: los artefactos de
 * `public/data` ya no lo traen — resolver la URL es responsabilidad de esta capa, no del pipeline.
 */
export const hydrateImageFromImageName = <T extends WithImageFields>(item: T): T => ({
  ...item,
  image: resolveLocalImageUrl(item.image_name) ?? null,
});