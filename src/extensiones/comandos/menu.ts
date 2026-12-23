import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Input,
    getKeybindings,
    getSelectPageIndex,
    isKeyRepeat,
    matchesKey,
    visibleWidth,
} from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { ATAJO_COMANDOS } from "../../comun/atajos.ts";
import { recortar } from "../../comun/texto.ts";
import { filtrarComandos } from "./catalogo.ts";
import type { Comando } from "./catalogo.ts";
import { crearFilas, desplazar } from "./filas.ts";
import type { Fila } from "./filas.ts";

export const ANCHO_MENU = 64;

// Espacio entre el borde del panel y el texto.
const MARGEN = 3;
// Arriba: aire, búsqueda y aire. Abajo: aire, ayuda y aire.
const FILAS_ARRIBA = 3;
const FILAS_ABAJO = 3;
// Parte de la terminal que ocupa como mucho.
const ALTO_MAXIMO = 0.65;

const CERRAR = "esc";
const AYUDA = "enter run · tab add arguments";

export interface Eleccion {
    nombre: string;
    // «escribir» lo deja en el editor para añadirle argumentos.
    accion: "ejecutar" | "escribir";
}

export interface Opciones {
    comandos: Comando[];
    theme: Theme;
    // Filas de la terminal, que pueden cambiar con el menú abierto.
    filasTerminal: () => number;
    // Las teclas que hacen lo mismo que un comando, ya escritas.
    teclasDe: (accion: string) => string;
    terminar: (eleccion: Eleccion | undefined) => void;
}

// Panel para `ctx.ui.custom()` como overlay: termina con lo elegido o
// undefined si se cierra.
export class Menu implements Component, Focusable {
    private readonly opciones: Opciones;
    private readonly busqueda: Input;
    private comandos: Comando[];
    private filas: Fila[];
    private elegido = 0;
    private inicio = 0;
    private alto = 1;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.busqueda = new Input({
            prompt: "",
            placeholder: "Search commands",
            placeholderStyle: (texto) => opciones.theme.fg("muted", texto),
        });
        this.comandos = opciones.comandos;
        this.filas = crearFilas(this.comandos, true);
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
    render(ancho: number) {
        const { theme, comandos, filasTerminal } = this.opciones;
        const fijas = FILAS_ARRIBA + FILAS_ABAJO;
        const terminal = filasTerminal();
        this.alto = Math.max(
            1,
            Math.min(
                crearFilas(comandos, true).length,
                Math.max(Math.floor(terminal * ALTO_MAXIMO), 12) - fijas,
                terminal - fijas,
            ),
        );
        this.inicio = desplazar(this.filas, this.elegido, this.inicio, this.alto);

        const visibles = this.filas.slice(this.inicio, this.inicio + this.alto);
        const lista = visibles.map((fila) => this.dibujarFila(fila, ancho));
        if (visibles.length === 0) {
            lista.push(this.linea(ancho, "No matching commands", "", "muted"));
        }
        while (lista.length < this.alto) {
            lista.push(this.linea(ancho));
        }
        const total = this.comandos.length;
        return [
            this.linea(ancho),
            this.dibujarBusqueda(ancho),
            this.linea(ancho),
            ...lista,
            this.linea(ancho),
            this.linea(ancho, AYUDA, total === 0 ? "" : `${this.elegido + 1}/${total}`, "dim"),
            this.linea(ancho),
        ].map((linea) => theme.bg("toolPendingBg", linea));
    }

    handleInput(datos: string) {
        const teclas = getKeybindings();
        const ultimo = this.comandos.length - 1;
        const pagina = getSelectPageIndex(teclas, datos, this.elegido, this.comandos.length, this.alto);
        if (matchesKey(datos, ATAJO_COMANDOS)) {
            // Mantener pulsado el atajo que lo abrió no lo cierra.
            if (!isKeyRepeat(datos)) {
                this.opciones.terminar(undefined);
            }
        } else if (teclas.matches(datos, "tui.select.cancel")) {
            this.opciones.terminar(undefined);
        } else if (matchesKey(datos, "tab")) {
            this.terminarCon("escribir");
        } else if (teclas.matches(datos, "tui.select.confirm")) {
            this.terminarCon("ejecutar");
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

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.elegir(this.elegido + Math.sign(evento.wheelDelta));
            return { handled: true };
        }
        if (evento.button !== "left" || (evento.type !== "press" && evento.type !== "click")) {
            return undefined;
        }
        const y = evento.y - FILAS_ARRIBA;
        const fila = y >= 0 && y < this.alto ? this.filas[this.inicio + y] : undefined;
        if (fila?.tipo === "comando") {
            this.elegir(fila.indice);
            if (evento.type === "click") {
                this.terminarCon("ejecutar");
            }
        }
        return { handled: true };
    }

    private elegir(indice: number) {
        this.elegido = Math.max(0, Math.min(indice, this.comandos.length - 1));
    }

    private terminarCon(accion: Eleccion["accion"]) {
        const comando = this.comandos[this.elegido];
        if (comando) {
            this.opciones.terminar({ nombre: comando.nombre, accion });
        }
    }

    private filtrar() {
        const texto = this.busqueda.getValue();
        this.comandos = filtrarComandos(this.opciones.comandos, texto);
        this.filas = crearFilas(this.comandos, this.comandos === this.opciones.comandos);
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

    private dibujarFila(fila: Fila, ancho: number) {
        const { theme, teclasDe } = this.opciones;
        if (fila.tipo === "vacia") {
            return this.linea(ancho);
        }
        if (fila.tipo === "grupo") {
            return theme.bold(this.linea(ancho, fila.texto, "", "accent"));
        }
        const { titulo, detalle, accion } = fila.comando;
        const elegida = fila.indice === this.elegido;
        const interior = Math.max(0, ancho - 2 * MARGEN);
        // Se recorta antes de pintar. La tecla solo sale si cabe entera, y el
        // texto secundario ocupa lo que queda.
        const izquierda = recortar(titulo, interior, "final");
        let libre = interior - visibleWidth(izquierda);
        const teclas = accion ? teclasDe(accion) : "";
        const derecha = visibleWidth(teclas) + 2 <= libre ? teclas : "";
        libre -= derecha === "" ? 0 : visibleWidth(derecha) + 2;
        const secundario = libre > 4 ? recortar(detalle, libre - 2, "final") : "";
        const medio = secundario === "" ? "" : `  ${secundario}`;
        const relleno = interior - visibleWidth(izquierda + medio + derecha);

        const margen = " ".repeat(Math.min(MARGEN, Math.floor(ancho / 2)));
        const resto = ancho - 2 * margen.length - interior;
        const linea =
            (elegida && margen !== "" ? theme.fg("accent", "▌") + margen.slice(1) : margen) +
            theme.fg("text", elegida ? theme.bold(izquierda) : izquierda) +
            theme.fg(elegida ? "muted" : "dim", medio) +
            " ".repeat(Math.max(0, relleno)) +
            theme.fg("muted", derecha) +
            margen +
            " ".repeat(Math.max(0, resto));
        return elegida ? theme.bg("selectedBg", linea) : linea;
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
