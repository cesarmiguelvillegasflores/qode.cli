import { DynamicBorder } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { Spacer, Text, matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Container } from "@earendil-works/pi-tui";
import { envolver } from "../../comun/envolver.ts";
import { textos } from "./textos.ts";

export interface Limites {
    /** Las filas que puede ocupar ahora. */
    alto: () => number;
    tema: () => Theme;
}

// Lo que solo se lee, frente a la lista o el campo con que se responde.
const seLee = (hijo: Component) =>
    hijo instanceof Text || hijo instanceof Spacer || hijo instanceof DynamicBorder;

const vacia = (linea: string) => visibleWidth(linea.trim()) === 0;

/**
 * Hace que una pregunta quepa en la pantalla. Pi la dibuja entera y recorta por abajo:
 * con un comando largo, las opciones quedaban fuera. Aquí se quedan fijas y se desplaza
 * lo que va antes, que hay que poder leer entero para aprobarlo.
 */
export function acotar(pregunta: Container, { alto, tema }: Limites) {
    let desde = 0;
    // Lo que se ve de lo que se desplaza, y cuánto se puede bajar; 0 si cabe todo.
    let pagina = 1;
    let tope = 0;
    // De qué línea de Pi sale cada fila, para el ratón.
    let origenes: (number | undefined)[] = [];

    const mover = (filas: number) => {
        desde = Math.max(0, Math.min(desde + filas, tope));
    };

    envolver(pregunta, "render", (dibujar) => (ancho) => {
        const lineas = dibujar(ancho);
        const maximo = alto();
        const respuesta = pregunta.children.findIndex((hijo) => !seLee(hijo));
        const desborda = lineas.length > maximo && respuesta > 0;
        // Pi se queda con las teclas de página si el menú no dice que son suyas.
        Object.assign(pregunta, { capturesViewportInput: desborda });
        if (!desborda) {
            desde = 0;
            tope = 0;
            origenes = [];
            return lineas;
        }

        const alturaDelPie = pregunta.children
            .slice(respuesta)
            .reduce((total, hijo) => total + hijo.render(ancho).length, 0);
        const corte = lineas.length - alturaDelPie;
        // El borde de arriba no se desplaza, ni cuentan las líneas vacías que rodean al texto.
        let inicio = 1;
        let fin = corte;
        while (inicio < fin && vacia(lineas[inicio]!)) {
            inicio++;
        }
        while (fin > inicio && vacia(lineas[fin - 1]!)) {
            fin--;
        }
        let pie = Array.from({ length: alturaDelPie }, (_, i) => corte + i);
        // El borde, el aviso y una línea vacía antes de las opciones.
        const FIJAS = 3;
        if (maximo - FIJAS - pie.length < FIJAS) {
            pie = pie.filter((i) => !vacia(lineas[i]!));
        }
        pagina = Math.max(1, Math.min(maximo - FIJAS - pie.length, fin - inicio));
        tope = fin - inicio - pagina;
        mover(0);

        const vistas = Array.from({ length: pagina }, (_, i) => inicio + desde + i);
        origenes = [0, ...vistas, undefined, undefined, ...pie];
        const aviso = ` ${textos().parte(desde + 1, desde + pagina, fin - inicio)}`;
        return [
            lineas[0]!,
            ...vistas.map((i) => lineas[i]!),
            tema().fg("warning", truncateToWidth(aviso, ancho, "…")),
            "",
            ...pie.map((i) => lineas[i]!),
        ];
    });

    envolver(pregunta as Component, "handleInput", (atender) => (datos) => {
        if (tope > 0) {
            // Una fila de la página anterior sirve de referencia.
            const salto = Math.max(1, pagina - 1);
            const filas = matchesKey(datos, "pageUp")
                ? -salto
                : matchesKey(datos, "pageDown")
                  ? salto
                  : matchesKey(datos, "shift+up")
                    ? -1
                    : matchesKey(datos, "shift+down")
                      ? 1
                      : undefined;
            if (filas !== undefined) {
                mover(filas);
                return;
            }
        }
        atender(datos);
    });

    envolver(pregunta as Component, "handleMouse", (atender) => (evento) => {
        if (tope === 0) {
            return atender(evento);
        }
        if (evento.type === "wheel") {
            mover(evento.wheelDelta ?? 0);
            return { handled: true };
        }
        const y = origenes[evento.y];
        return y === undefined ? undefined : atender({ ...evento, y });
    });
}
