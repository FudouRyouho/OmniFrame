---
Estado: "referencia"
Rol: "Documentar el rol de src/shared/types/ y sus límites"
Impacto_ID: "G-Types"
Fidelidad_Fisica: "Project/src/shared/types/"
Fecha_de_creacion: "2026-04-17"
Fecha_de_actualizacion: "2026-12-23"
---

# Type System Boundaries

## Regla de prioridad

El tipado compartido prioriza:
1. logica
2. mapeo
3. UI

## Lo que sí incluye

- tipos compartidos por dominio
- constantes y opciones necesarias para editores y consumidores
- re-export central desde `index.ts`
- re-export de los tipos de los datos generados, que se declaran en `omniframe-items/types/dataset.ts`

## Frontera con `omniframe-items`

`omniframe-items/types/dataset.ts` declara la forma de los datasets, porque quien produce el dato define su forma.

- **Sólo entra un tipo si la generación lo usa.** Lo que la app deriva del dato (iconos, alias, efectos, entidades hidratadas) se queda en `shared/types/`.
- **Son sólo tipos.** El paquete no exporta valores por esa vía, así que nada suyo llega a la app compilada.
- **La app los importa desde `shared/types/`**, no desde el paquete: es la única puerta.

Se justifica un paquete propio de tipos si aparece otro consumidor de los datos, si ambos lados necesitan compartir código que se ejecuta o si la app tiene que instalarse sin la cosecha.

## Lo que no incluye

- conveniencias exclusivas de UI
- campos inventados que no existen en la fuente
- tipos propios del motor de builds

El vocabulario semántico canónico que respalda estos tipos vive en `../semantic/damage-types.md` y similares.
Antes de añadir un tipo nuevo a `shared/types/`, verificar si ya existe o está pendiente en el diccionario semántico.

**Decisión de implementación:** ver `DC-OQ-TYPES-1` en [`closed-decisions.md`](closed-decisions.md).

