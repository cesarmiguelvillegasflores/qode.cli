import type { Theme } from "@earendil-works/pi-coding-agent";
import { wrapTextWithAnsi } from "@earendil-works/pi-tui";
import { TECLA_MODO, nombreDeTecla } from "../../comun/atajos.ts";
import { completadas, indiceActual } from "../../comun/tareas.ts";
import type { Tarea } from "../../comun/tareas.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { INTERIOR } from "./caja.ts";
import type { Linea } from "./caja.ts";
import { textos } from "./textos.ts";

// Lo que sigue al título del panel.
export function cuentaDeTodos(tareas: readonly Tarea[], theme: Theme) {
    const t = textos();
    if (tareas.length === 0) {
        return "";
    }
    return theme.fg("muted", ` · ${t.cuenta(completadas(tareas), tareas.length)}`);
}

function dibujarTarea({ titulo, estado, nota }: Tarea, theme: Theme): Linea[] {
    const texto = escaparLinea(titulo);
    const [marca, pintado] = {
        completed: [theme.fg("success", "✓"), theme.fg("dim", theme.strikethrough(texto))],
        in_progress: [theme.fg("accent", "◐"), theme.fg("accent", texto)],
        pending: [theme.fg("muted", "○"), theme.fg("text", texto)],
    }[estado] as [string, string];
    // De un paso hecho, la nota ya no hace falta.
    const conNota =
        nota === undefined || estado === "completed"
            ? pintado
            : pintado + theme.fg("muted", ` · ${escaparLinea(nota)}`);
    return wrapTextWithAnsi(conNota, INTERIOR - 2).map((linea, i) => `${i === 0 ? marca : " "} ${linea}`);
}

/**
 * La lista en `alto` filas como mucho. Si no cabe, enseña el paso actual con
 * los que quepan alrededor, y cuántos hay antes y después. Sin pasos, dice cómo
 * conseguirlos.
 */
export function dibujarTodos(tareas: readonly Tarea[], alto: number, theme: Theme): Linea[] {
    if (tareas.length === 0) {
        const aviso = wrapTextWithAnsi(textos().sinTodos(nombreDeTecla(TECLA_MODO)), INTERIOR);
        return aviso.slice(0, Math.max(0, alto)).map((linea) => theme.fg("muted", linea));
    }
    const bloques = tareas.map((tarea) => dibujarTarea(tarea, theme));
    const filas = (desde: number, hasta: number) =>
        bloques.slice(desde, hasta).reduce((total, bloque) => total + bloque.length, 0) +
        (desde > 0 ? 1 : 0) +
        (hasta < bloques.length ? 1 : 0);
    if (filas(0, bloques.length) <= alto) {
        return bloques.flat();
    }
    const indice = indiceActual(tareas);
    const actual = indice < 0 ? tareas.length - 1 : indice;
    let desde = actual;
    let hasta = actual + 1;
    // Primero uno de antes, para ver de dónde viene; después, lo que falta.
    if (desde > 0 && filas(desde - 1, hasta) <= alto) {
        desde--;
    }
    while (hasta < bloques.length && filas(desde, hasta + 1) <= alto) {
        hasta++;
    }
    while (desde > 0 && filas(desde - 1, hasta) <= alto) {
        desde--;
    }
    const t = textos();
    return [
        ...(desde > 0 ? [theme.fg("dim", t.antes(desde))] : []),
        ...bloques.slice(desde, hasta).flat(),
        ...(hasta < bloques.length ? [theme.fg("dim", t.despues(bloques.length - hasta))] : []),
        // Un paso con más líneas que el panel se corta.
    ].slice(0, Math.max(0, alto));
}
