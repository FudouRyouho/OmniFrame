# Clases de mods — cómo los agrupa la wiki

> Estado: activo
> Rol: taxonomía de mods según la wiki, con sus reglas de apilado
> Fuente de verdad de: las clases y variantes de mods · cuáles se excluyen entre sí
> No usar para: valores de un mod puntual · listas ítem por ítem (están en los raw y en el módulo) · el modelado hacia el engine
> Última actualización: 2026-12-31
> Fuente: https://wiki.warframe.com/w/Mod
> Fuente actualizada: 2026-12-30
> Raw: mod-classes.wikitext · galvanized-mods.wikitext · precept.wikitext · set-mods.wikitext · warframe-augment-mods.wikitext · weapon-augment-mods.wikitext

Los raw de [Galvanized Mods](https://wiki.warframe.com/w/Galvanized_Mods), [Precept](https://wiki.warframe.com/w/Precept), [Set Mods](https://wiki.warframe.com/w/Mods/Set_Mods), [Warframe Augment Mods](https://wiki.warframe.com/w/Warframe_Augment_Mods) y [Weapon Augment Mods](https://wiki.warframe.com/w/Weapon_Augment_Mods) son **fuentes citadas**. El dato ítem por ítem sale de [`../sources/mods-data.lua`](../sources/mods-data.lua) (`Module:Mods/data`).

## Mods estándar y sus variantes

Dan un bono directo a un solo stat. En cada categoría hay un estándar por stat, y **las variantes del mismo mod no se pueden equipar juntas**.

| Variante | Qué la distingue |
|---|---|
| Normal | la base |
| Flawed | rango máximo 3, efecto menor |
| Primed | rango máximo 10, efecto mayor |
| Umbra | efecto de Primed más un segundo stat contra Sentient; forman set |
| Amalgam | un bono principal y propiedades extra, a veces sobre otro ítem |
| Galvanized | base algo menor y acumulaciones por muerte |
| Archon | efecto extra al usar habilidades que cumplan una condición |

## Mods no estándar

Se apilan con los estándar, con excepciones.

| Clase | Qué hace |
|---|---|
| Nightmare | dos bonos sobre el mismo ítem |
| Corrupted | un bono y una penalización |
| Conditional | se activa con una condición de combate (incluye los de Acolyte) |
| Augment | cambia una habilidad o un arma concreta |
| Riven | hasta tres bonos y una penalización al azar, para un arma |
| Set | cada mod tiene su efecto y comparte un bono que crece con la cantidad equipada |

Excepción de apilado: los de Critical Chance de Corrupted no se apilan con su estándar, y Split Flights es excluyente con Split Chamber.

## Ranuras especiales

| Clase | Ranura |
|---|---|
| Aura | ranura de aura; beneficia al escuadrón y suma capacidad |
| Stance | ranura de stance en melee |
| Exilus | utilidad y movimiento; ranura exilus o una normal |
| Peculiar | exilus sólo cosmético |

## Otros

| Clase | Qué es |
|---|---|
| Precept | las habilidades de un compañero |
| Parazon | Requiem, Antivirus y Potency |
| Railjack | mods del Plexus |
| Conclave | PvP; algunos también sirven en PvE |
