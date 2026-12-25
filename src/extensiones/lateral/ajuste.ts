import { guardarAjuste, leerAjuste } from "../../comun/ajustes.ts";
import { PANELES } from "./paneles.ts";
import type { Contraidos } from "./paneles.ts";

const CLAVE = "collapsedPanels";

// Los paneles que el usuario dejó contraídos. Lo que no se entienda se ignora.
export function leerContraidos(ruta: string): Contraidos {
    const valor = leerAjuste(ruta, CLAVE);
    return new Set(PANELES.filter((panel) => Array.isArray(valor) && valor.includes(panel)));
}

export function guardarContraidos(ruta: string, contraidos: Contraidos) {
    guardarAjuste(ruta, CLAVE, PANELES.filter((panel) => contraidos.has(panel)));
}
