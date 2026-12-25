import { guardarAjuste, leerAjuste } from "../../comun/ajustes.ts";
import { CONTRAIDOS_AL_EMPEZAR, PANELES } from "./paneles.ts";
import type { Contraidos, Panel } from "./paneles.ts";

const CLAVE = "sidePanels";
// El ajuste anterior: solo la lista de los contraídos, sin decir nada de los demás.
const CLAVE_ANTERIOR = "collapsedPanels";

const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
    typeof valor === "object" && valor !== null && !Array.isArray(valor);

// Los paneles que el usuario dejó contraídos. Del que no haya dicho nada, o no se
// entienda, vale como empieza.
export function leerContraidos(ruta: string): Contraidos {
    const guardados = leerAjuste(ruta, CLAVE);
    const anteriores = leerAjuste(ruta, CLAVE_ANTERIOR);
    const contraido = (panel: Panel) => {
        const valor = esObjeto(guardados) ? guardados[panel] : undefined;
        if (valor === "open" || valor === "collapsed") {
            return valor === "collapsed";
        }
        return CONTRAIDOS_AL_EMPEZAR.has(panel) || (Array.isArray(anteriores) && anteriores.includes(panel));
    };
    return new Set(PANELES.filter(contraido));
}

export function guardarContraidos(ruta: string, contraidos: Contraidos) {
    const valores = PANELES.map((panel) => [panel, contraidos.has(panel) ? "collapsed" : "open"]);
    guardarAjuste(ruta, CLAVE, Object.fromEntries(valores));
}
