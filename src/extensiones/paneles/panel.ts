import type { Theme } from "@earendil-works/pi-coding-agent";
import { Container, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { enmarcar, ladoDelMarco } from "../../comun/marco.ts";
import { adaptar, ventana } from "./contenido.ts";
import type { Fila } from "./contenido.ts";
import { textos } from "./textos.ts";

// Espacio entre el borde y el menú a cada lado.
const MARGEN = 2;
// Con menos filas se quita el aire dentro y fuera del panel.
const FILAS_CON_AIRE = 16;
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
    borde: (texto: string) => string;
}

// Dibuja un menú de Pi dentro del panel. No recibe el foco: las teclas van
// directamente al menú, como cuando ocupa el sitio del editor.
export class Panel implements Component {
    private readonly opciones: Opciones;
    // Un contenedor sabe pasarle el ratón al menú; Pi no exporta cómo hacerlo.
    private readonly caja = new Container();
    private filas: Fila[] = [];
    // Filas del panel encima de la primera del menú.
    private encima = 0;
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
        const { titulo, seCierra, filasTerminal, borde } = this.opciones;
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

        const aire = filasTerminal() < FILAS_CON_AIRE ? 0 : 1;
        this.encima = 1 + aire;
        // Al filtrar, el menú de Pi encoge: el panel no, para que no salte.
        const maximo = Math.max(1, filasTerminal() - 2 - 4 * aire);
        this.alto = Math.min(
            maximo,
            Math.max(contenido.length, ancho === this.ancho ? this.alto : 0),
        );
        this.ancho = ancho;
        this.altoMenu = lineas.length;

        const { filas, antes, despues } = ventana(contenido, this.alto);
        const aviso = (texto: string): Fila => ({ texto: theme.fg("dim", texto) });
        this.filas = [
            ...(antes ? [aviso(`↑ ${textos().mas(antes)}`)] : []),
            ...filas,
            ...(despues ? [aviso(`↓ ${textos().mas(despues)}`)] : []),
        ];
        const vacia: Fila = { texto: "" };
        const dentro = ancho - 2 * ladoDelMarco(ancho);
        const pintadas = [
            ...Array<Fila>(aire).fill(vacia),
            ...this.filas,
            ...Array<Fila>(this.alto - this.filas.length + aire).fill(vacia),
        ].map((fila) => pintar(fila, dentro, this.margen(ancho), theme));
        return enmarcar(pintadas, ancho, borde);
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        const origen = this.filas[evento.y - this.encima]?.origen;
        const x = evento.x - ladoDelMarco(evento.width) - this.margen(evento.width);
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
        return ladoDelMarco(ancho) === 0 ? 0 : MARGEN;
    }

    private interior(ancho: number) {
        return Math.max(1, ancho - 2 * (ladoDelMarco(ancho) + this.margen(ancho)));
    }
}

function pintar({ texto, elegida }: Fila, ancho: number, margen: number, theme: Theme) {
    const interior = Math.max(1, ancho - 2 * margen);
    const recortado = visibleWidth(texto) > interior ? truncateToWidth(texto, interior, "") : texto;
    const lado = " ".repeat(margen);
    const relleno = " ".repeat(Math.max(0, interior - visibleWidth(recortado)));
    if (!elegida) {
        return lado + recortado + relleno + lado;
    }
    // La marca y el fondo no tocan el borde.
    const marca = margen > 0 ? theme.fg("accent", "▌") : "";
    const hueco = " ".repeat(Math.max(0, margen - 1));
    const fila = marca + recortado + relleno + lado.slice(hueco.length);
    return hueco + conFondo(fila, theme.getBgAnsi("selectedBg")) + hueco;
}

// Los menús de Pi quitan el fondo al terminar un color: se vuelve a poner.
function conFondo(linea: string, fondo: string) {
    return `${fondo}${linea.replace(/\x1b\[(?:0|49|0;[\d;]*)?m/g, (quitar) => quitar + fondo)}\x1b[49m`;
}
