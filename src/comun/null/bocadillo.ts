import type { Component, Focusable, OverlayOptions, TUI, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { enmarcar, ladoDelMarco } from "../marco.ts";
import type { Colita } from "../marco.ts";
import { transparentar } from "../transparencia.ts";
import { sinPreguntas } from "../tui.ts";
import type { Zona } from "../zonas.ts";
import { FOTOGRAMA_VIAJE } from "./capa.ts";
import type { Pantalla } from "./movimiento.ts";

// Lo que tarda en salir de null hasta su tamaño.
export const DURACION_BROTE = 180;
// Columnas entre el borde izquierdo y la colita, si null no está pegado a un lado.
const COLITA = 3;
// Lo que mide al empezar a salir.
const ANCHO_INICIAL = 12;
const ALTO_INICIAL = 3;
// Filas que tiene el contenido como poco, aunque el globo tape a null.
const FILAS_MINIMAS = 3;
// Los dos lados del borde.
const BORDES = 2;
// La fila 0 es de la barra superior.
const FILAS_BARRA = 1;

// Dónde cabe un globo que sale de null.
export interface Sitio {
    // La colita, en columnas del globo.
    colita: Colita;
    col: number;
    ancho: number;
    altoMaximo: number;
}

// Encima de null o debajo, donde haya más sitio, con la colita sobre su centro.
export function sitioDelBocadillo(nulo: Zona, pantalla: Pantalla, anchoDeseado: number): Sitio {
    const encima = nulo.fila - FILAS_BARRA;
    const debajo = pantalla.filas - (nulo.fila + nulo.alto);
    const arriba = encima >= debajo;
    const ancho = Math.min(anchoDeseado, pantalla.columnas);
    const centro = nulo.col + Math.floor(nulo.ancho / 2);
    const col = Math.max(0, Math.min(centro - COLITA, pantalla.columnas - ancho));
    return {
        // El globo está encima: la colita le sale por abajo.
        colita: { lado: arriba ? "abajo" : "arriba", col: centro - col },
        col,
        ancho,
        altoMaximo: Math.max(FILAS_MINIMAS + 2, arriba ? encima : debajo),
    };
}

// Lo que mide un globo de `ancho` por `alto` cuando ha salido en parte (de 0 a
// 1), sin que la colita se mueva de su columna de la pantalla.
export function brotar(sitio: Sitio, alto: number, avance: number) {
    const suave = 1 - (1 - Math.max(0, Math.min(1, avance))) ** 3;
    const entre = (inicial: number, final: number) =>
        Math.round(Math.min(inicial, final) + (final - Math.min(inicial, final)) * suave);
    const ancho = entre(ANCHO_INICIAL, sitio.ancho);
    const colita = Math.max(1, Math.min(Math.round((sitio.colita.col * ancho) / sitio.ancho), ancho - 2));
    return {
        ancho,
        alto: entre(ALTO_INICIAL, alto),
        col: Math.max(0, sitio.col + sitio.colita.col - colita),
        colita: { ...sitio.colita, col: colita },
    };
}

// Lo que va dentro del globo. Las filas del puntero le llegan contadas desde su
// primera línea.
export interface Contenido extends Focusable {
    // Las columnas que quiere, sin los bordes; puede cambiar.
    readonly ancho: number;
    // Líneas de exactamente `ancho` columnas; como mucho `alto`, que es 3 o más.
    dibujar(ancho: number, alto: number): string[];
    handleInput(datos: string): void;
    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined;
}

export interface OpcionesBocadillo {
    tui: TUI;
    contenido: Contenido;
    // De dónde sale. Se pide en cada fotograma: null o la terminal cambian.
    nulo: () => Zona;
    borde: (texto: string) => string;
}

// Un globo que sale de null, esté donde esté, y toma el teclado: para lo que
// se elige o se escribe hablando con él. El de las explicaciones, que solo se
// lee y viaja con null, es globo.ts.
export class Bocadillo implements Component, Focusable {
    // Las de su overlay: Pi las guarda por referencia y las lee en cada
    // fotograma, así que el globo sigue a null.
    readonly opciones: OverlayOptions;
    private readonly o: OpcionesBocadillo;
    private readonly comienzo = Date.now();
    private reloj: ReturnType<typeof setInterval> | undefined;
    // Las filas dibujadas por última vez.
    private alto = 0;

    constructor(opciones: OpcionesBocadillo) {
        this.o = opciones;
        // Fuera de los bordes se ve la conversación.
        transparentar(opciones.tui);
        const medidas = () => brotar(this.sitio(), this.alto, this.avance());
        const fila = () => this.fila();
        this.opciones = {
            visible: sinPreguntas(opciones.tui),
            get width() {
                return medidas().ancho;
            },
            get col() {
                return medidas().col;
            },
            get row() {
                return fila();
            },
        };
        this.reloj = setInterval(() => {
            if (this.avance() >= 1) {
                this.dispose();
            }
            opciones.tui.requestRender();
        }, FOTOGRAMA_VIAJE);
        this.reloj.unref();
    }

    get focused() {
        return this.o.contenido.focused;
    }

    set focused(valor: boolean) {
        this.o.contenido.focused = valor;
    }

    invalidate() {}

    dispose() {
        clearInterval(this.reloj);
        this.reloj = undefined;
    }

    // `ancho` es el que dan sus opciones.
    render(ancho: number) {
        const sitio = this.sitio();
        const interior = (total: number) => total - 2 * ladoDelMarco(total);
        const lineas = this.o.contenido.dibujar(interior(sitio.ancho), sitio.altoMaximo - 2);
        const { alto, colita } = brotar(sitio, lineas.length + 2, this.avance());
        // Mientras sale va vacío: el contenido no cabe hasta el final.
        const dentro =
            ancho === sitio.ancho && alto === lineas.length + 2
                ? lineas
                : Array<string>(Math.max(0, alto - 2)).fill(" ".repeat(interior(ancho)));
        this.alto = dentro.length + 2;
        return enmarcar(dentro, ancho, this.o.borde, colita);
    }

    handleInput(datos: string) {
        this.o.contenido.handleInput(datos);
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (this.avance() < 1) {
            return undefined;
        }
        const lado = ladoDelMarco(evento.width);
        return this.o.contenido.handleMouse({ ...evento, x: evento.x - lado, y: evento.y - 1 });
    }

    private avance() {
        return Math.min(1, (Date.now() - this.comienzo) / DURACION_BROTE);
    }

    private sitio() {
        const { rows, columns } = this.o.tui.terminal;
        return sitioDelBocadillo(
            this.o.nulo(),
            { filas: rows, columnas: columns },
            this.o.contenido.ancho + BORDES,
        );
    }

    // Pegado a null por el lado de la colita.
    private fila() {
        const nulo = this.o.nulo();
        return this.sitio().colita.lado === "abajo"
            ? Math.max(0, nulo.fila - this.alto)
            : nulo.fila + nulo.alto;
    }
}
