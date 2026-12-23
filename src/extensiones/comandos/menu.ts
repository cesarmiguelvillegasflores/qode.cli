import { getSelectListTheme } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Container,
    Input,
    SelectList,
    getKeybindings,
    isKeyRepeat,
    matchesKey,
    truncateToWidth,
} from "@earendil-works/pi-tui";
import type { Component, Focusable } from "@earendil-works/pi-tui";
import { ATAJO_COMANDOS } from "../../comun/atajos.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { filtrarComandos } from "./catalogo.ts";
import type { Comando } from "./catalogo.ts";

const FILAS_VISIBLES = 12;
const AYUDA = "type to filter · ↑↓ move · enter run · tab add arguments · esc close";

export interface Eleccion {
    nombre: string;
    // «escribir» lo deja en el editor para añadirle argumentos.
    accion: "ejecutar" | "escribir";
}

function linea(texto: () => string): Component {
    return {
        render: () => [texto()],
        invalidate() {},
    };
}

// Menú para `ctx.ui.custom()`: termina con lo elegido o undefined si se cierra.
// Es un Container para que Pi lleve los clics a la lista.
export class Menu extends Container implements Focusable {
    private readonly busqueda = new Input();
    private readonly comandos: Comando[];
    private readonly terminar: (eleccion: Eleccion | undefined) => void;
    private lista: SelectList;

    constructor(
        comandos: Comando[],
        theme: Theme,
        terminar: (eleccion: Eleccion | undefined) => void,
    ) {
        super();
        this.comandos = comandos;
        this.terminar = terminar;
        this.lista = this.crearLista();
        this.addChild(linea(() => theme.fg("accent", theme.bold("Commands"))));
        this.addChild(this.busqueda);
        this.addChild(this.lista);
        this.addChild(linea(() => theme.fg("dim", AYUDA)));
    }

    // El cursor se dibuja en la búsqueda.
    get focused() {
        return this.busqueda.focused;
    }

    set focused(valor: boolean) {
        this.busqueda.focused = valor;
    }

    // Pi falla si una línea supera el ancho, y la lista lo hace en terminales
    // muy estrechas.
    override render(ancho: number) {
        return super.render(ancho).map((l) => truncateToWidth(l, ancho));
    }

    handleInput(datos: string) {
        const teclas = getKeybindings();
        if (matchesKey(datos, ATAJO_COMANDOS)) {
            // Mantener pulsado el atajo que lo abrió no lo cierra.
            if (!isKeyRepeat(datos)) {
                this.terminar(undefined);
            }
        } else if (matchesKey(datos, "tab")) {
            const elegido = this.lista.getSelectedItem();
            if (elegido) {
                this.terminar({ nombre: elegido.value, accion: "escribir" });
            }
        } else if (
            teclas.matches(datos, "tui.select.up") ||
            teclas.matches(datos, "tui.select.down") ||
            teclas.matches(datos, "tui.select.pageUp") ||
            teclas.matches(datos, "tui.select.pageDown") ||
            teclas.matches(datos, "tui.select.confirm") ||
            teclas.matches(datos, "tui.select.cancel")
        ) {
            this.lista.handleInput(datos);
        } else {
            const antes = this.busqueda.getValue();
            this.busqueda.handleInput(datos);
            if (this.busqueda.getValue() !== antes) {
                this.filtrar();
            }
        }
    }

    private filtrar() {
        const posicion = this.children.indexOf(this.lista);
        this.lista = this.crearLista();
        this.children[posicion] = this.lista;
    }

    private crearLista() {
        const lista = new SelectList(
            filtrarComandos(this.comandos, this.busqueda.getValue()).map(
                ({ nombre, descripcion }) => ({
                    value: nombre,
                    label: escaparLinea(`/${nombre}`),
                    description: descripcion,
                }),
            ),
            FILAS_VISIBLES,
            getSelectListTheme(),
        );
        lista.onSelect = ({ value }) => this.terminar({ nombre: value, accion: "ejecutar" });
        lista.onCancel = () => this.terminar(undefined);
        return lista;
    }
}
