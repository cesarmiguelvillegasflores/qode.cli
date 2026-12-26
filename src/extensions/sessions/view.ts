import type { Theme } from "@earendil-works/pi-coding-agent";
import { Input, fuzzyFilter, getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { TECLA_SESIONES } from "../../shared/shortcuts.ts";
import type { Elemento } from "../../shared/rows.ts";
import { enmarcar, ladoDelMarco } from "../../shared/frame.ts";
import { Menu } from "../../shared/menu.ts";
import { tituloDeSesion } from "../../shared/session.ts";
import { escaparLinea, recortar } from "../../shared/text.ts";
import { antiguedad } from "./sessions.ts";
import type { Sesion } from "./sessions.ts";
import { textos } from "./texts.ts";

export const ANCHO_VISTA = 78;

const MARGEN = 3;

export type Eleccion = { tipo: "sesion"; sesion: Sesion } | { tipo: "nueva" } | { tipo: "todas" };

interface Fila extends Elemento {
    eleccion: Eleccion;
}

export interface Opciones {
    sesiones: readonly Sesion[];
    ahora: number;
    alElegir: (eleccion: Eleccion) => void;
    // Guarda el nombre; vacío lo quita. Si no puede, lo avisa y devuelve false.
    renombrar: (sesion: Sesion, nombre: string) => boolean;
    theme: Theme;
    filasTerminal: () => number;
    borde: (texto: string) => string;
    cerrar: () => void;
}

// Las sesiones del proyecto y, al renombrar una, su nombre en el mismo panel.
export class Vista implements Component, Focusable {
    private readonly opciones: Opciones;
    private readonly menu: Menu<Fila>;
    private sesiones: readonly Sesion[];
    private renombrando: { sesion: Sesion; campo: Input } | undefined;
    private conFoco = false;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.sesiones = opciones.sesiones;
        const { theme, ahora } = opciones;
        this.menu = new Menu<Fila>({
            id: "sesiones",
            elementos: this.crearFilas(),
            filtrar: (filas, busqueda) =>
                busqueda.trim() === "" ? filas : fuzzyFilter(filas, busqueda, ({ titulo }) => titulo),
            teclasDe: () => [],
            alLado: ({ eleccion }) =>
                eleccion.tipo === "sesion"
                    ? theme.fg("dim", antiguedad(eleccion.sesion.modificada, ahora))
                    : eleccion.tipo === "todas"
                      ? theme.fg("dim", "/resume")
                      : "",
            textos: textos().menu,
            atajos: [TECLA_SESIONES],
            theme,
            filasTerminal: opciones.filasTerminal,
            borde: opciones.borde,
            alElegir: ({ eleccion }, accion) => {
                if (accion === "confirmar") {
                    opciones.alElegir(eleccion);
                } else if (eleccion.tipo === "sesion") {
                    this.empezarARenombrar(eleccion.sesion);
                }
            },
            cerrar: opciones.cerrar,
        });
    }

    get focused() {
        return this.conFoco;
    }

    // El cursor se dibuja donde se escribe.
    set focused(valor: boolean) {
        this.conFoco = valor;
        this.menu.focused = valor && !this.renombrando;
        if (this.renombrando) {
            this.renombrando.campo.focused = valor;
        }
    }

    invalidate() {}

    render(anchoTotal: number) {
        return this.renombrando ? this.dibujarNombre(this.renombrando.campo, anchoTotal) : this.menu.render(anchoTotal);
    }

    handleInput(datos: string) {
        if (!this.renombrando) {
            this.menu.handleInput(datos);
            return;
        }
        const { sesion, campo } = this.renombrando;
        const teclas = getKeybindings();
        if (matchesKey(datos, TECLA_SESIONES)) {
            if (!isKeyRepeat(datos)) {
                this.opciones.cerrar();
            }
        } else if (teclas.matches(datos, "tui.select.cancel")) {
            this.volver();
        } else if (teclas.matches(datos, "tui.select.confirm")) {
            if (!isKeyRepeat(datos)) {
                this.guardar(sesion, campo.getValue());
            }
        } else {
            campo.handleInput(datos);
        }
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        return this.renombrando ? { handled: true } : this.menu.handleMouse(evento);
    }

    private crearFilas(): Fila[] {
        const t = textos();
        return [
            ...this.sesiones.map((sesion): Fila => ({
                eleccion: { tipo: "sesion", sesion },
                grupo: sesion.actual ? t.grupos.actual : t.grupos.anteriores,
                titulo: escaparLinea(tituloDeSesion(sesion.nombre, sesion.primerMensaje)) || t.sinMensajes,
            })),
            { eleccion: { tipo: "nueva" }, grupo: t.grupos.mas, titulo: t.nueva },
            { eleccion: { tipo: "todas" }, grupo: t.grupos.mas, titulo: t.verTodas },
        ];
    }

    private empezarARenombrar(sesion: Sesion) {
        const { theme } = this.opciones;
        const campo = new Input({
            prompt: "",
            placeholder: escaparLinea(sesion.primerMensaje) || textos().renombrar.sinNombre,
            placeholderStyle: (texto) => theme.fg("muted", texto),
        });
        campo.setValue(sesion.nombre ?? "");
        this.renombrando = { sesion, campo };
        this.focused = this.conFoco;
    }

    private volver() {
        this.renombrando = undefined;
        this.focused = this.conFoco;
    }

    private guardar(sesion: Sesion, escrito: string) {
        const nombre = escrito.trim();
        if (nombre !== (sesion.nombre ?? "")) {
            if (!this.opciones.renombrar(sesion, nombre)) {
                return;
            }
            const { nombre: _anterior, ...resto } = sesion;
            const nueva: Sesion = { ...resto, ...(nombre !== "" && { nombre }) };
            this.sesiones = this.sesiones.map((una) => (una.id === sesion.id ? nueva : una));
            this.menu.reemplazar(this.crearFilas());
        }
        this.volver();
    }

    private dibujarNombre(campo: Input, anchoTotal: number) {
        const { theme, borde } = this.opciones;
        const ancho = anchoTotal - 2 * ladoDelMarco(anchoTotal);
        const margen = Math.min(MARGEN, Math.floor(ancho / 4));
        const interior = Math.max(1, ancho - 2 * margen);
        const linea = (texto = "") =>
            " ".repeat(margen) + texto + " ".repeat(Math.max(0, ancho - margen - visibleWidth(texto)));
        const t = textos().renombrar;
        const ayuda = campo.getValue().trim() === "" ? t.ayudaVacio : t.ayuda;
        return enmarcar(
            [
                linea(),
                linea(theme.fg("accent", theme.bold(recortar(t.titulo, interior, "final")))),
                linea(),
                linea(campo.render(interior)[0]),
                linea(),
                linea(theme.fg("dim", recortar(ayuda, interior, "final"))),
                linea(),
            ],
            anchoTotal,
            borde,
        );
    }
}
