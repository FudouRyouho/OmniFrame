/**
 * Qué ítem hay en cada canal: el quién sale de la Capa D; el nombre y la imagen, del catálogo.
 */
import { useEffect, useState } from 'react';
import type { BaseItem } from '@shared/types';
import type { LoadoutSlot } from '@shared/types/scene-compose';
import { Registry } from '@shared/data/DataRegistry';
import { useViewModel } from './use-view-model';

export type EquippedItems = Partial<Record<LoadoutSlot, BaseItem>>;

export function useEquippedItems(): EquippedItems {
  const { entities } = useViewModel();
  const [items, setItems] = useState<EquippedItems>({});

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const entries = await Promise.all(
        entities.map(async ({ channel, domain, unique_name }) => {
          if (!channel || !domain) return null;
          const item = await Registry.getItemById(domain, unique_name);
          return item ? [channel, item] : null;
        }),
      );
      if (mounted) setItems(Object.fromEntries(entries.filter((entry) => entry !== null)) as EquippedItems);
    };
    void load();
    return () => {
      mounted = false;
    };
  }, [entities]);

  return items;
}
