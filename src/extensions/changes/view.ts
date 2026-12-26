import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS, TECLA_EDITOR, TECLA_LAZYGIT, TECLA_NULL } from "../../shared/shortcuts.ts";
import { bordeConTitulo } from "../../shared/box.ts";
import { sumar } from "../../shared/changes.ts";
import type { Arbol } from "../../shared/changes.ts";
import type { EditorAbierto } from "../../shared/editor/file.ts";
import { ANCHO_MINI } from "../../shared/pet.ts";
import { recortar } from "../../shared/text.ts";
import type { Zona } from "../../shared/zones.ts";
import type { Anfitrion, Guia } from "./guide.ts";
import { ajustar, aLosLados, pintarCuenta } from "./line.ts";
import { Lista } from "./list.ts";
import type { Elegible } from "./list.ts";
import { dibujarPie } from "./footer.ts";
import type { Accion, Boton, BotonPuesto } from "./footer.ts";
import { textos } from "./texts.ts";
import { Visor } from "./viewer.ts";
import type { Opciones as OpcionesVisor, Tramo } from "./viewer.ts";

// Los dos bordes y la ayuda.
const FILAS_FIJAS = 3;
// Un borde y un espacio a cada lado.
const LADOS = 4;
const SEPARADOR = " │ ";
// Con menos columnas, la lista y el diff se turnan.
const COLUMNAS_PARA_DOS = 80;
const PARTE_DE_LA_LISTA = 0.3;
const LISTA_MINIMA = 28;
const LISTA_MAXIMA = 50;
// null en miniatura debajo de la lista, si a ella le quedan bastantes filas.
const ALTO_NULL = 4;
const ALTO_PARA_NULL = 16;

export interface Opciones extends OpcionesVisor {
    arboles: readonly Arbol[];
    // La ruta absoluta del que se abre ya, con el teclado en su diff: al salir de él
    // se cierra todo.
    inicial?: string | undefined;
    // Un editor para ese archivo, que llama a `cerrar` al acabar, o por qué no se puede.
    abrirEditor: (elegido: Elegible, linea: number | undefined, cerrar: () => void) => Promise<EditorAbierto | string>;
    // Lo abre en el editor del usuario. Al cerrarlo hay que llamar a `releer()` de la vista.
    abrirEnElSuyo: (elegido: Elegible, linea: number | undefined) => void;
    // Si lo usa también para editar aquí.
    siempreEnElSuyo: () => boolean;
    // Los cambios que hay ahora.
    releer: () => Promise<readonly Arbol[] | undefined>;
    // Al cerrarlo hay que llamar a `releer()` de la vista.
    abrirLazygit: () => void;
    // null, si no está ocupado en otra parte.
    crearGuia?: (anfitrion: Anfitrion) => Guia;
    theme: Theme;
    filasTerminal: () => number;
    borde: (texto: string) => string;
    cerrar: () => void;
}

// Dónde quedó cada cosa en el último dibujo, para el ratón.
interface Sitio {
    // La primera columna del diff; 0 si ocupa todo el ancho.
    diff: number;
    botones: readonly BotonPuesto[];
    ancho: number;
    // Las filas del cuerpo, entre los bordes y el pie.
    alto: number;
}

// A pantalla completa: los archivos cambiados a la izquierda y, a la derecha, el
// elegido entero con sus cambios, donde también se edita. El teclado está en uno de los dos.
export class Vista implements Component, Focusable {
    private readonly opciones: Opciones;
    private arboles: readonly Arbol[];
    private readonly lista: Lista;
    private readonly visor: Visor;
    private enElDiff = false;
    // En el sitio del diff, y entonces el teclado es suyo.
    private editando: EditorAbierto | undefined;
    private abriendo = false;
    private cerrada = false;
    private aviso = "";
    private enfocada = false;
    private readonly guia: Guia | undefined;
    private sitio: Sitio;

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.arboles = opciones.arboles;
        this.lista = new Lista(opciones.arboles, opciones.theme);
        this.visor = new Visor(opciones);
        if (opciones.inicial !== undefined) {
            this.enElDiff = this.lista.elegir(opciones.inicial);
        }
        this.visor.mostrar(this.lista.elegido);
        this.sitio = { diff: 0, botones: [], ancho: 0, alto: opciones.filasTerminal() - FILAS_FIJAS };
        this.guia = opciones.crearGuia?.({
            casa: () => this.casaDeNull(),
            resaltar: (tramo) => this.visor.resaltar(tramo),
            zonaDe: (tramo) => this.zonaDe(tramo),
            redibujar: opciones.redibujar,
        });
    }

    get focused() {
        return this.enfocada;
    }

    // El cursor se dibuja en la búsqueda.
    set focused(valor: boolean) {
        this.enfocada = valor;
        this.lista.busqueda.focused = valor && !this.enElDiff && !this.editando;
        if (this.editando) {
            this.editando.editor.focused = valor;
        }
    }

    dispose() {
        this.cerrada = true;
        this.guia?.cerrar();
        this.editando?.soltar();
        this.editando = undefined;
    }

    invalidate() {
        this.visor.olvidarColores();
        this.editando?.editor.invalidate();
    }

    handleInput(datos: string) {
        if (this.editando) {
            this.editando.editor.handleInput(datos);
            return;
        }
        if (this.guia?.tecla(datos)) {
            return;
        }
        this.aviso = "";
        if (matchesKey(datos, TECLA_CAMBIOS)) {
            // Mantener pulsada la tecla que la abrió no la cierra.
            if (!isKeyRepeat(datos)) {
                this.opciones.cerrar();
            }
        } else if (matchesKey(datos, TECLA_EDITOR)) {
            this.pedirEditar(datos, true);
        } else if (matchesKey(datos, TECLA_LAZYGIT)) {
            if (!isKeyRepeat(datos)) {
                this.opciones.abrirLazygit();
            }
        } else if (this.guia && matchesKey(datos, TECLA_NULL)) {
            this.explicar(datos);
        } else if (matchesKey(datos, "tab")) {
            this.pedirEditar(datos);
        } else if (this.enElDiff) {
            this.teclaDelDiff(datos);
        } else {
            this.teclaDeLaLista(datos);
        }
    }

    private teclaDeLaLista(datos: string) {
        const teclas = getKeybindings();
        if (teclas.matches(datos, "tui.select.cancel")) {
            this.opciones.cerrar();
        } else if (teclas.matches(datos, "tui.select.confirm")) {
            this.pasarAlDiff(this.lista.elegido !== undefined);
        } else if (teclas.matches(datos, "tui.select.up")) {
            this.cambiar(-1);
        } else if (teclas.matches(datos, "tui.select.down")) {
            this.cambiar(1);
        } else if (teclas.matches(datos, "tui.select.pageUp")) {
            this.visor.desplazar(-this.visor.pagina);
        } else if (teclas.matches(datos, "tui.select.pageDown")) {
            this.visor.desplazar(this.visor.pagina);
        } else {
            this.lista.escribir(datos);
            this.visor.mostrar(this.lista.elegido);
        }
    }

    private teclaDelDiff(datos: string) {
        // Antes que cancelar: con algo señalado, ctrl+c lo copia.
        if (this.visor.tecla(datos)) {
            return;
        }
        if (getKeybindings().matches(datos, "tui.select.cancel")) {
            if (this.visor.soltar()) {
                return;
            }
            if (this.opciones.inicial !== undefined) {
                this.opciones.cerrar();
            } else {
                this.pasarAlDiff(false);
            }
        } else if (matchesKey(datos, "e")) {
            this.pedirEditar(datos);
        }
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        const { diff, botones } = this.sitio;
        // Con una sola columna, está la que tiene el teclado.
        const sobreElDiff = diff === 0 ? this.enElDiff || this.editando !== undefined : evento.x >= diff;
        const pie = evento.y === evento.height - 2;
        if (this.editando) {
            const { editor } = this.editando;
            const pulsa = evento.type === "click" && evento.button === "left";
            // Al arrastrar para seleccionar se puede salir de su sitio.
            if (evento.type === "drag" || (sobreElDiff && !pie)) {
                return editor.handleMouse({ ...evento, x: evento.x - (diff || LADOS / 2), y: evento.y - 1 });
            }
            if (pie && pulsa) {
                editor.pulsarPie(evento.x - LADOS / 2);
            } else if (pulsa && this.lista.hayArchivoEn(evento.y - 1)) {
                // Ir a otro archivo: con cambios sin guardar, pregunta y se queda.
                editor.salir();
            }
            if (this.editando || !pulsa || pie) {
                return { handled: true };
            }
        }
        if (this.guia?.hablando && evento.button === "left" && evento.type === "press") {
            // Señalar o elegir otra cosa: null ya terminó con esto.
            this.guia.terminar();
        }
        const enElVisor = { ...evento, x: evento.x - (diff || LADOS / 2), y: evento.y - 1 };
        if (evento.type === "wheel" && evento.wheelDelta) {
            if (sobreElDiff) {
                this.visor.handleMouse(enElVisor);
            } else {
                this.cambiar(Math.sign(evento.wheelDelta));
            }
        } else if (evento.type === "drag" || (evento.type === "press" && sobreElDiff && !pie)) {
            if (evento.type === "press") {
                this.pasarAlDiff(this.lista.elegido !== undefined);
            }
            return this.visor.handleMouse(enElVisor);
        } else if (evento.type === "click" && evento.button === "left") {
            this.aviso = "";
            if (pie) {
                const x = evento.x - LADOS / 2;
                const boton = botones.find(({ desde, hasta }) => x >= desde && x < hasta);
                if (boton) {
                    this.hacer(boton.accion);
                }
            } else if (!sobreElDiff && this.lista.pulsar(evento.y - 1)) {
                this.visor.mostrar(this.lista.elegido);
                // Con las dos columnas, su diff ya se ve.
                this.pasarAlDiff(diff === 0);
            }
        }
        return { handled: true };
    }

    private hacer(accion: Accion) {
        switch (accion) {
            case "editar":
                this.pedirEditar();
                break;
            case "enElSuyo":
                this.pedirEditar(undefined, true);
                break;
            case "explicar":
                this.explicar();
                break;
            case "lazygit":
                this.opciones.abrirLazygit();
                break;
        }
    }

    // Lo señalado en el archivo elegido o, sin nada, sus cambios.
    private explicar(tecla?: string) {
        const { elegido } = this.lista;
        const { lineas } = this.visor;
        if (!this.guia || !elegido || (tecla && isKeyRepeat(tecla))) {
            return;
        }
        if (!lineas) {
            this.aviso = this.visor.leyendoElegido ? "" : textos().noLoVeo;
            return;
        }
        const { senalado, senaladoVacio, primerCambio: cambio } = this.visor;
        if (senaladoVacio) {
            this.aviso = textos().senaladoVacio;
            return;
        }
        // Se explica en el archivo, y después se suele querer mirar por él.
        this.pasarAlDiff(true);
        this.guia.explicar({ elegido, lineas, senalado, cambio });
    }

    private casaDeNull(): Zona | undefined {
        const { diff, alto } = this.sitio;
        if (diff === 0 || alto < ALTO_PARA_NULL) {
            return undefined;
        }
        // Las últimas filas del cuerpo, tras el borde de arriba.
        return { id: "null", fila: 1 + alto - ALTO_NULL, col: LADOS / 2, ancho: ANCHO_MINI, alto: ALTO_NULL };
    }

    private zonaDe(tramo: Tramo): Zona {
        const { diff, ancho } = this.sitio;
        const col = diff || LADOS / 2;
        const { fila, alto } = this.visor.sitioDe(tramo);
        return { id: "cambio", fila: 1 + fila, col, ancho: Math.max(1, ancho - col - LADOS / 2), alto, borde: "dentro" };
    }

    private cambiar(pasos: number) {
        this.lista.mover(pasos);
        this.visor.mostrar(this.lista.elegido);
    }

    private pasarAlDiff(valor: boolean) {
        this.enElDiff = valor;
        this.focused = this.enfocada;
    }

    private pedirEditar(tecla?: string, enElSuyo = this.opciones.siempreEnElSuyo()) {
        const { elegido } = this.lista;
        // Lo que ya no está no se puede editar.
        if (!elegido || elegido.archivo.tipo === "borrado" || (tecla && isKeyRepeat(tecla))) {
            return;
        }
        if (enElSuyo) {
            this.opciones.abrirEnElSuyo(elegido, this.visor.lineaActual);
        } else {
            void this.editar(elegido);
        }
    }

    private async editar(elegido: Elegible) {
        if (this.abriendo) {
            return;
        }
        this.abriendo = true;
        try {
            // Por donde está el cursor: al llegar, la primera línea que cambió.
            const abierto = await this.opciones.abrirEditor(elegido, this.visor.lineaActual, () => {
                void this.dejarDeEditar();
            });
            if (typeof abierto === "string") {
                this.aviso = abierto;
            } else if (this.cerrada) {
                abierto.soltar();
            } else {
                // Mientras se abría pudo elegirse otro.
                this.lista.elegir(elegido.ruta);
                this.visor.mostrar(this.lista.elegido);
                this.editando = abierto;
                this.focused = this.enfocada;
            }
        } finally {
            this.abriendo = false;
        }
        this.opciones.redibujar();
    }

    // Vuelve al diff, ya con lo que se guardó.
    private async dejarDeEditar() {
        this.editando?.soltar();
        this.editando = undefined;
        this.focused = this.enfocada;
        await this.releer();
    }

    /** Dice algo en el pie, hasta la próxima tecla. */
    avisar(texto: string) {
        this.aviso = texto;
        this.opciones.redibujar();
    }

    /** Lee otra vez los cambios, que pudieron cambiar fuera de la vista. */
    async releer() {
        const arboles = await this.opciones.releer().catch(() => undefined);
        if (arboles) {
            this.arboles = arboles;
            this.lista.reemplazar(arboles);
            this.visor.mostrar(this.lista.elegido);
            if (!this.lista.elegido) {
                this.pasarAlDiff(false);
            }
        }
        this.opciones.redibujar();
    }

    render(ancho: number) {
        const { theme, borde } = this.opciones;
        const archivos = this.arboles.flatMap(({ cambios }) => cambios.archivos);
        const interior = Math.max(1, ancho - LADOS);
        const alto = Math.max(1, this.opciones.filasTerminal() - FILAS_FIJAS);
        this.sitio.ancho = ancho;
        this.sitio.alto = alto;
        const t = textos();
        const total = `${theme.fg("muted", `${t.archivos(archivos.length)} ·`)} ${pintarCuenta(theme, sumar(archivos))}`;
        const titulo =
            theme.fg("accent", theme.bold(t.titulo)) + theme.fg("muted", ` · ${t.worktrees(this.arboles.length)}`);
        const fila = (texto: string) => `${borde("│")} ${texto} ${borde("│")}`;
        return [
            bordeConTitulo(theme, borde, ancho, titulo, total),
            ...this.dibujarCuerpo(interior, alto, ancho >= COLUMNAS_PARA_DOS).map(fila),
            fila(ajustar(this.dibujarPie(interior), interior)),
            borde(`╰${"─".repeat(Math.max(0, ancho - 2))}╯`),
        ];
    }

    private dibujarCuerpo(ancho: number, alto: number, dos: boolean): string[] {
        const { lista, enElDiff, guia } = this;
        const editor = this.editando?.editor;
        const dibujarDerecha = (sitio: number) =>
            editor ? editor.dibujar(sitio, alto).slice(0, alto) : this.visor.dibujar(sitio, alto, enElDiff);
        if (!dos) {
            this.sitio.diff = 0;
            return enElDiff || editor ? dibujarDerecha(ancho) : lista.dibujar(ancho, alto, true);
        }
        const deLaLista = Math.max(LISTA_MINIMA, Math.min(Math.floor(ancho * PARTE_DE_LA_LISTA), LISTA_MAXIMA));
        const antes = deLaLista + SEPARADOR.length;
        this.sitio.diff = LADOS / 2 + antes;
        const derecha = dibujarDerecha(ancho - antes);
        const separador = this.opciones.borde(SEPARADOR);
        const casa = guia && this.casaDeNull() ? ["", ...guia.dibujarCasa(deLaLista)] : [];
        const izquierda = [
            ...lista.dibujar(deLaLista, alto - casa.length, !enElDiff && !editor),
            ...casa.map((linea) => ajustar(linea, deLaLista)),
        ];
        return izquierda.map((linea, i) => linea + separador + derecha[i]);
    }

    private dibujarPie(ancho: number) {
        const { theme } = this.opciones;
        this.sitio.botones = [];
        if (this.editando) {
            return this.editando.editor.dibujarPie(ancho);
        }
        if (this.aviso !== "") {
            return theme.fg("warning", recortar(this.aviso, ancho, "final"));
        }
        const { posicion, elegido } = this.lista;
        const t = textos();
        if (this.guia?.hablando) {
            return aLosLados(theme.fg("dim", recortar(t.ayudaNull, ancho, "final")), theme.fg("dim", posicion), ancho);
        }
        const botones: Boton[] = [];
        if (elegido && elegido.archivo.tipo !== "borrado") {
            // En la lista, las letras son de la búsqueda.
            botones.push({ accion: "editar", texto: this.enElDiff ? t.editarDiff : t.editarLista });
            if (!this.opciones.siempreEnElSuyo()) {
                botones.push({ accion: "enElSuyo", texto: t.enElSuyo });
            }
        }
        if (this.guia && elegido && !elegido.archivo.opaco && !this.visor.senaladoVacio) {
            botones.push({
                accion: "explicar",
                texto: this.visor.senalado ? t.explicarSenalado : t.explicar,
            });
        }
        botones.push({ accion: "lazygit", texto: t.lazygit });
        const ayuda = this.enElDiff ? t.ayudaDiff(this.opciones.inicial !== undefined) : t.ayudaLista;
        const { linea, puestos } = dibujarPie(theme, botones, ayuda, posicion, ancho);
        this.sitio.botones = puestos;
        return linea;
    }
}
