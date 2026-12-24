import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { pintarCon } from "../papeles.ts";
import { marcar, transparentar } from "../transparencia.ts";
import type { Zona } from "../zonas.ts";
import { FOTOGRAMA_VIAJE, abrirCapa, mover } from "./capa.ts";
import { dibujarPose, duracionDe, enCamino, poseEn } from "./movimiento.ts";
import { trazoDe } from "./tamano.ts";

export interface OpcionesViaje {
    tui: TUI;
    tema: () => Theme;
    desde: Zona;
    // Se pide en cada fotograma: la terminal puede cambiar de tamaño.
    hasta: () => Zona;
    alLlegar: () => void;
}

// null se desliza, sin hablar, de un dibujo suyo a otro, cambiando de tamaño
// por el camino. Devuelve cómo interrumpirlo: entonces no llega.
export function viajar({ tui, tema, desde, hasta, alLlegar }: OpcionesViaje): () => void {
    transparentar(tui);
    const capa = abrirCapa(tui);
    const trazo = trazoDe(process.env);
    const comienzo = Date.now();

    function dibujar() {
        const pantalla = { filas: tui.terminal.rows, columnas: tui.terminal.columns };
        const salida = poseEn(desde, pantalla);
        const llegada = poseEn(hasta(), pantalla);
        const ms = Date.now() - comienzo;
        if (ms >= duracionDe(salida, llegada)) {
            interrumpir();
            alLlegar();
            return;
        }
        const { punto, lineas } = dibujarPose(enCamino(salida, llegada, ms), 0, trazo);
        mover(
            capa,
            punto,
            lineas.map((linea) => pintarCon(tui, tema(), "logo", linea)),
        );
        marcar(capa.lineas);
        tui.requestRender();
    }
    function interrumpir() {
        clearInterval(reloj);
        capa.handle.hide();
    }

    const reloj = setInterval(dibujar, FOTOGRAMA_VIAJE);
    reloj.unref();
    dibujar();
    return interrumpir;
}
