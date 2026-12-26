import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { formatearTiempo } from "../../shared/format.ts";
import type { Proceso } from "../../shared/processes.ts";
import { escaparLinea, recortar } from "../../shared/text.ts";
import { INTERIOR } from "./box.ts";
import type { Linea } from "./box.ts";
import { aLosLados } from "./list.ts";
import { textos } from "./texts.ts";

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
