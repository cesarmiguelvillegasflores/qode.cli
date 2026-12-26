import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Input,
    getKeybindings,
    getSelectPageIndex,
    isKeyRepeat,
    matchesKey,
    visibleWidth,
} from "@earendil-works/pi-tui";
import type { Component, Focusable, KeyId, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { nombreDeTecla } from "./atajos.ts";
import { crearFilas, desplazar } from "./filas.ts";
import type { Elemento, Fila } from "./filas.ts";
import { enmarcar, ladoDelMarco } from "./marco.ts";
import { recortar } from "./texto.ts";

export const ANCHO_MENU = 66;

// Espacio entre el borde y el texto.
const MARGEN = 3;
// Arriba: borde, búsqueda y separación. Abajo: separación, ayuda y borde.
const FILAS_ARRIBA = 3;
const FILAS_ABAJO = 3;
// Con menos filas se quita el aire entre el borde y el contenido.
const FILAS_CON_AIRE = 16;
// Parte de la terminal que ocupa como mucho.
const ALTO_MAXIMO = 0.65;

const CERRAR = "esc";

// «completar» es Tab; «confirmar», Enter o un clic.
export type Accion = "confirmar" | "completar";

export interface Opciones<T extends Elemento> {
    // Qué menú es, para quien necesite reconocerlo (la ayuda).
    id?: string;
    elementos: T[];
    // Sin nada escrito debe devolver la misma lista, que se muestra por grupos.
    filtrar: (elementos: T[], busqueda: string) => T[];
    // Las teclas que se muestran a la derecha, como las escribe Pi.
    teclasDe: (elemento: T) => readonly string[];
    // Un texto ya pintado que va a la derecha en vez de las teclas.
    alLado?: (elemento: T) => string;
    textos: { buscar: string; sinResultados: string; ayuda: string };
    // Las teclas que abren el menú, que también lo cierran.
    atajos: readonly KeyId[];
    theme: Theme;
    // Filas de la terminal, que pueden cambiar con el menú abierto.
    filasTerminal: () => number;
    // El del editor.
    borde: (texto: string) => string;
    alElegir: (elemento: T, accion: Accion) => void;
    cerrar: () => void;
    // Tras cada dibujo, la fila de cada elemento visible, contando desde el
    // borde de arriba (la fila 0): para que la ayuda pueda señalarlos.
    alDibujar?: (filas: { fila: number; elemento: T; elegido: boolean }[]) => void;
}

// Lista por grupos con búsqueda, en un panel para `ctx.ui.custom()` como
// overlay. La comparten el menú de comandos y el de atajos.
export class Menu<T extends Elemento = Elemento> implements Component, Focusable {
    readonly id: string | undefined;
    private readonly opciones: Opciones<T>;
    private readonly busqueda: Input;
    // La lista completa y lo que queda de ella con lo buscado.
    private todos: T[];
    private elementos: T[];
    private filas: Fila<T>[];
    private elegido = 0;
    private inicio = 0;
    private aire = 1;
    private alto = 1;

    constructor(opciones: Opciones<T>) {
        this.opciones = opciones;
        this.id = opciones.id;
        this.busqueda = new Input({
            prompt: "",
            placeholder: opciones.textos.buscar,
            placeholderStyle: (texto) => opciones.theme.fg("muted", texto),
        });
        this.todos = opciones.elementos;
        this.elementos = this.todos;
        this.filas = crearFilas(this.elementos, true);
    }

    // El cursor se dibuja en la búsqueda.
    get focused() {
        return this.busqueda.focused;
    }

    set focused(valor: boolean) {
        this.busqueda.focused = valor;
    }

    invalidate() {}

    // El alto sale de la lista completa: al filtrar, el panel no se mueve.
    render(anchoTotal: number) {
        const { filasTerminal, borde } = this.opciones;
        const ancho = anchoTotal - 2 * ladoDelMarco(anchoTotal);
        const terminal = filasTerminal();
        this.aire = terminal < FILAS_CON_AIRE ? 0 : 1;
        const fijas = FILAS_ARRIBA + FILAS_ABAJO + 2 * this.aire;
        this.alto = Math.max(
            1,
            Math.min(
                crearFilas(this.todos, true).length,
                Math.max(Math.floor(terminal * ALTO_MAXIMO), 12) - fijas,
                terminal - fijas,
            ),
        );
        this.inicio = desplazar(this.filas, this.elegido, this.inicio, this.alto);

        const visibles = this.filas.slice(this.inicio, this.inicio + this.alto);
        const lista = visibles.map((fila) => this.dibujarFila(fila, ancho));
        if (visibles.length === 0) {
            lista.push(this.linea(ancho, this.opciones.textos.sinResultados, "", "muted"));
        }
        while (lista.length < this.alto) {
            lista.push(this.linea(ancho));
        }
        const total = this.elementos.length;
        const aire = this.aire ? [this.linea(ancho)] : [];
        this.opciones.alDibujar?.(
            visibles.flatMap((fila, i) =>
                fila.tipo === "elemento"
                    ? [
                          {
                              fila: FILAS_ARRIBA + this.aire + i,
                              elemento: fila.elemento,
                              elegido: fila.indice === this.elegido,
                          },
                      ]
                    : [],
            ),
        );
        const lineas = [
            ...aire,
            this.dibujarBusqueda(ancho),
            this.linea(ancho),
            ...lista,
            this.linea(ancho),
            this.linea(ancho, this.opciones.textos.ayuda, total === 0 ? "" : `${this.elegido + 1}/${total}`, "dim"),
            ...aire,
        ];
        return enmarcar(lineas, anchoTotal, borde);
    }

    handleInput(datos: string) {
        const teclas = getKeybindings();
        const ultimo = this.elementos.length - 1;
        const pagina = getSelectPageIndex(teclas, datos, this.elegido, this.elementos.length, this.alto);
        if (this.opciones.atajos.some((atajo) => matchesKey(datos, atajo))) {
            // Mantener pulsada la tecla que lo abrió no lo cierra.
            if (!isKeyRepeat(datos)) {
                this.opciones.cerrar();
            }
        } else if (teclas.matches(datos, "tui.select.cancel")) {
            this.opciones.cerrar();
        } else if (matchesKey(datos, "tab")) {
            this.usar("completar");
        } else if (teclas.matches(datos, "tui.select.confirm")) {
            this.usar("confirmar");
        } else if (teclas.matches(datos, "tui.select.up")) {
            this.elegir(this.elegido === 0 ? ultimo : this.elegido - 1);
        } else if (teclas.matches(datos, "tui.select.down")) {
            this.elegir(this.elegido === ultimo ? 0 : this.elegido + 1);
        } else if (pagina !== undefined) {
            this.elegir(pagina);
        } else {
            const antes = this.busqueda.getValue();
            this.busqueda.handleInput(datos);
            if (this.busqueda.getValue() !== antes) {
                this.filtrar();
            }
        }
    }

    // Cambia los datos de los elementos, que siguen siendo los mismos y en el
    // mismo orden, sin perder lo buscado ni el elegido.
    reemplazar(elementos: T[]) {
        const indice = this.todos.indexOf(this.elementos[this.elegido]!);
        const { inicio } = this;
        this.todos = elementos;
        this.filtrar();
        // Con otro título puede dejar de coincidir con lo buscado.
        this.elegir(this.elementos.indexOf(elementos[indice]!));
        this.inicio = inicio;
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.elegir(this.elegido + Math.sign(evento.wheelDelta));
            return { handled: true };
        }
        if (evento.button !== "left" || (evento.type !== "press" && evento.type !== "click")) {
            return undefined;
        }
        const y = evento.y - FILAS_ARRIBA - this.aire;
        const fila = y >= 0 && y < this.alto ? this.filas[this.inicio + y] : undefined;
        if (fila?.tipo === "elemento") {
            this.elegir(fila.indice);
            if (evento.type === "click") {
                this.usar("confirmar");
            }
        }
        return { handled: true };
    }

    private elegir(indice: number) {
        this.elegido = Math.max(0, Math.min(indice, this.elementos.length - 1));
    }

    private usar(accion: Accion) {
        const elemento = this.elementos[this.elegido];
        if (elemento) {
            this.opciones.alElegir(elemento, accion);
        }
    }

    private filtrar() {
        const texto = this.busqueda.getValue();
        this.elementos = this.opciones.filtrar(this.todos, texto);
        this.filas = crearFilas(this.elementos, this.elementos === this.todos);
        this.elegido = 0;
        this.inicio = 0;
    }

    private dibujarBusqueda(ancho: number) {
        const interior = ancho - 2 * MARGEN;
        const campo = interior - CERRAR.length - 1;
        if (campo < 1) {
            return this.linea(ancho);
        }
        const margen = " ".repeat(MARGEN);
        return (
            margen +
            this.busqueda.render(campo)[0] +
            " " +
            this.opciones.theme.fg("muted", CERRAR) +
            margen
        );
    }

    private dibujarFila(fila: Fila<T>, ancho: number) {
        const { theme, teclasDe, alLado } = this.opciones;
        if (fila.tipo === "vacia") {
            return this.linea(ancho);
        }
        if (fila.tipo === "grupo") {
            return theme.bold(this.linea(ancho, fila.texto, "", "accent"));
        }
        const { titulo, detalle = "" } = fila.elemento;
        const elegida = fila.indice === this.elegido;
        const interior = Math.max(0, ancho - 2 * MARGEN);
        // Se recorta antes de pintar. Salen las teclas que quepan enteras, y el
        // texto secundario ocupa lo que queda.
        const izquierda = recortar(titulo, interior, "final");
        let libre = interior - visibleWidth(izquierda);
        const lado = alLado?.(fila.elemento) ?? "";
        const derecha = alLado
            ? visibleWidth(lado) <= libre - 2
                ? lado
                : ""
            : theme.fg("muted", lasQueQuepan(teclasDe(fila.elemento), libre - 2));
        libre -= visibleWidth(derecha) === 0 ? 0 : visibleWidth(derecha) + 2;
        const secundario = libre > 4 ? recortar(detalle, libre - 2, "final") : "";
        const medio = secundario === "" ? "" : `  ${secundario}`;
        const relleno = interior - visibleWidth(izquierda + medio + derecha);

        const margen = " ".repeat(Math.min(MARGEN, Math.floor(ancho / 2)));
        const resto = ancho - 2 * margen.length - interior;
        const hueco = margen.slice(0, margen.length > 1 ? 1 : 0);
        const linea =
            (elegida && hueco !== "" ? theme.fg("accent", "▌") + margen.slice(2) : margen.slice(hueco.length)) +
            theme.fg("text", elegida ? theme.bold(izquierda) : izquierda) +
            theme.fg(elegida ? "muted" : "dim", medio) +
            " ".repeat(Math.max(0, relleno)) +
            derecha +
            margen.slice(hueco.length) +
            " ".repeat(Math.max(0, resto));
        // La marca y el fondo no tocan el borde.
        return hueco + (elegida ? theme.bg("selectedBg", linea) : linea) + hueco;
    }

    // Una línea del ancho del panel con un texto a cada lado.
    private linea(ancho: number, izquierda = "", derecha = "", color: "accent" | "muted" | "dim" = "dim") {
        const interior = ancho - 2 * MARGEN;
        if (interior < 1 || izquierda === "") {
            return " ".repeat(ancho);
        }
        const texto = recortar(izquierda, interior, "final");
        const libre = interior - visibleWidth(texto);
        const lado = visibleWidth(derecha) < libre ? derecha : "";
        const margen = " ".repeat(MARGEN);
        return (
            margen +
            this.opciones.theme.fg(color, texto + " ".repeat(libre - visibleWidth(lado)) + lado) +
            margen
        );
    }
}

// Las primeras teclas que caben en `ancho`, separadas por comas.
function lasQueQuepan(teclas: readonly string[], ancho: number) {
    let texto = "";
    for (const tecla of teclas) {
        const siguiente = (texto === "" ? "" : `${texto}, `) + nombreDeTecla(tecla);
        if (visibleWidth(siguiente) > ancho) {
            break;
        }
        texto = siguiente;
    }
    return texto;
}
