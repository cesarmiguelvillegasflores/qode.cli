import type { Estado } from "./estado.ts";
import type { Info, PasoLeccion } from "./lecciones.ts";
import { textosLecciones } from "./textos-lecciones.ts";

// Lo que dice null cuando el usuario abre una pantalla que el paso actual no
// esperaba: la comenta y, al cerrarla, la lección sigue donde estaba.
export function reaccion(paso: PasoLeccion, info: Info, estado: Estado): string | undefined {
    const { pantalla } = estado;
    if (pantalla === "chat" || (paso.en ?? ["chat"]).includes(pantalla)) {
        return undefined;
    }
    const texto = textosLecciones().reacciones[pantalla];
    return typeof texto === "function" ? texto(info) : texto;
}
