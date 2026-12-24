import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { marcar, transparentar } from "../transparencia.ts";
import type { Zona } from "../zonas.ts";
import { FOTOGRAMA, abrirCapa, mover } from "./capa.ts";
import { DURACION_VIAJE, interpolar, lineasMascota, posarEn } from "./movimiento.ts";

export interface OpcionesViaje {
    tui: TUI;
    tema: () => Theme;
    desde: Zona;
    // Se pide en cada fotograma: la terminal puede cambiar de tamaño.
    hasta: () => Zona;
    alLlegar: () => void;
}

// null se desliza, sin hablar, de un dibujo suyo a otro sitio. Devuelve cómo
// interrumpirlo: entonces no llega.
export function viajar({ tui, tema, desde, hasta, alLlegar }: OpcionesViaje): () => void {
    transparentar(tui);
    const capa = abrirCapa(tui);
    const comienzo = Date.now();

    function dibujar() {
        const pantalla = { filas: tui.terminal.rows, columnas: tui.terminal.columns };
        const progreso = (Date.now() - comienzo) / DURACION_VIAJE;
        if (progreso >= 1) {
            interrumpir();
            alLlegar();
            return;
        }
        mover(
            capa,
            interpolar(posarEn(desde, pantalla), posarEn(hasta(), pantalla), progreso),
            lineasMascota(0).map((linea) => tema().fg("accent", linea)),
        );
        marcar(capa.lineas);
        tui.requestRender();
    }
    function interrumpir() {
        clearInterval(reloj);
        capa.handle.hide();
    }

    const reloj = setInterval(dibujar, FOTOGRAMA);
    reloj.unref();
    dibujar();
    return interrumpir;
}
