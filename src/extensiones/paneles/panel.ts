import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { adaptar, ventana } from "./contenido.ts";
import type { Fila } from "./contenido.ts";

// Espacio a cada lado del menú, y filas vacías encima y debajo.
const MARGEN = 2;
const AIRE = 1;
const CERRAR = "esc";

export interface Opciones {
    menu: Component;
    // Para los menús de Pi que no muestran ninguno.
    titulo?: string | undefined;
    // Si Esc lo cierra.
    seCierra: boolean;
    // El activo en cada fotograma: puede cambiar con el menú abierto.
    tema: () => Theme;
    filasTerminal: () => number;
}

// Dibuja un menú de Pi dentro del panel. No recibe el foco: las teclas van
// directamente al menú, como cuando ocupa el sitio del editor.
export class Panel implements Component {
    private readonly opciones: Opciones;
    // Un contenedor sabe pasarle el ratón al menú; Pi no exporta cómo hacerlo.
    private readonly caja = new Container();
    private filas: Fila[] = [];
    private alto = 0;
    private ancho = 0;
    private altoMenu = 0;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.caja.addChild(opciones.menu);
    }

    // Pi invalida el menú donde está montado.
    invalidate() {}

    render(ancho: number) {
        const { titulo, seCierra, filasTerminal } = this.opciones;
        const theme = this.opciones.tema();
        const interior = this.interior(ancho);
        const lineas = this.caja.render(interior);
        const contenido = adaptar(lineas);
        if (titulo !== undefined) {
            contenido.unshift({ texto: theme.fg("accent", theme.bold(titulo)) }, { texto: "" });
        }
        const primera = contenido[0];
        if (seCierra && primera && !primera.elegida) {
            const texto = primera.texto.trimEnd();
            const libre = interior - visibleWidth(texto) - CERRAR.length;
            if (libre > 0) {
                primera.texto = texto + " ".repeat(libre) + theme.fg("muted", CERRAR);
            }
        }

        // Al filtrar, el menú de Pi encoge: el panel no, para que no salte.
        const maximo = Math.max(1, filasTerminal() - 2 * AIRE - 2);
        this.alto = Math.min(
            maximo,
            Math.max(contenido.length, ancho === this.ancho ? this.alto : 0),
        );
        this.ancho = ancho;
        this.altoMenu = lineas.length;

        const { filas, antes, despues } = ventana(contenido, this.alto);
        const aviso = (texto: string): Fila => ({ texto: theme.fg("dim", texto) });
        this.filas = [
            ...(antes ? [aviso(`↑ ${antes} more`)] : []),
            ...filas,
            ...(despues ? [aviso(`↓ ${despues} more`)] : []),
        ];
        const vacia: Fila = { texto: "" };
        return [
            ...Array<Fila>(AIRE).fill(vacia),
            ...this.filas,
            ...Array<Fila>(this.alto - this.filas.length + AIRE).fill(vacia),
        ].map((fila) => pintar(fila, ancho, this.margen(ancho), theme));
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        const origen = this.filas[evento.y - AIRE]?.origen;
        const x = evento.x - this.margen(evento.width);
        const interior = this.interior(evento.width);
        if (origen === undefined || x < 0 || x >= interior) {
            return { handled: true };
        }
        const resultado = this.caja.handleMouse({
            ...evento,
            x,
            y: origen,
            width: interior,
            height: this.altoMenu,
        });
        if (!resultado) {
            return { handled: true };
        }
        // Pi daría el foco al panel: el menú ya lo tiene.
        const { focus: _focus, ...resto } = resultado;
        return resto;
    }

    private margen(ancho: number) {
        return ancho > 4 * MARGEN ? MARGEN : 0;
    }

    private interior(ancho: number) {
        return Math.max(1, ancho - 2 * this.margen(ancho));
    }
}

function pintar({ texto, elegida }: Fila, ancho: number, margen: number, theme: Theme) {
    const interior = Math.max(1, ancho - 2 * margen);
    const recortado = visibleWidth(texto) > interior ? truncateToWidth(texto, interior, "") : texto;
    const lado = " ".repeat(margen);
    const izquierda = elegida && margen > 0 ? theme.fg("accent", "▌") + lado.slice(1) : lado;
    const relleno = " ".repeat(Math.max(0, interior - visibleWidth(recortado)));
    return conFondo(
        izquierda + recortado + relleno + lado,
        theme.getBgAnsi(elegida ? "selectedBg" : "toolPendingBg"),
    );
}

// Los menús de Pi quitan el fondo al terminar un color: se vuelve a poner.
function conFondo(linea: string, fondo: string) {
    return `${fondo}${linea.replace(/\x1b\[(?:0|49|0;[\d;]*)?m/g, (quitar) => quitar + fondo)}\x1b[49m`;
}
