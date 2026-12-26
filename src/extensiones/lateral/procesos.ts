import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { formatearTiempo } from "../../comun/formato.ts";
import type { Proceso } from "../../comun/procesos.ts";
import { escaparLinea, recortar } from "../../comun/texto.ts";
import { INTERIOR } from "./caja.ts";
import type { Linea } from "./caja.ts";
import { aLosLados } from "./lista.ts";
import { textos } from "./textos.ts";

/** Cada proceso y cuánto lleva en marcha, en `alto` filas como mucho. */
export function dibujarProcesos(procesos: readonly Proceso[], alto: number, theme: Theme): Linea[] {
    const lineas = procesos.map(({ comando, desde, pausado }) => {
        const tiempo = pausado ? textos().enPausa : formatearTiempo(Date.now() - desde);
        const visible = recortar(escaparLinea(comando), INTERIOR - 2 - visibleWidth(tiempo) - 2, "final");
        return aLosLados(`${pausado ? theme.fg("warning", "○") : theme.fg("success", "●")} ${theme.fg("text", visible)}`, theme.fg("muted", tiempo));
    });
    // Con una sola fila, cuántos hay lo dice la esquina del panel.
    if (lineas.length <= alto || alto < 2) {
        return lineas.slice(0, Math.max(0, alto));
    }
    const caben = alto - 1;
    return [...lineas.slice(0, caben), theme.fg("dim", textos().despues(lineas.length - caben))];
}
