import type { Theme } from "@earendil-works/pi-coding-agent";
import { getKeybindings, isKeyRepeat, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { TECLA_CAMBIOS } from "../../comun/atajos.ts";
import { bordeConTitulo } from "../../comun/caja.ts";
import { sumar } from "../../comun/cambios.ts";
import type { Archivo } from "../../comun/cambios.ts";
import { recortar } from "../../comun/texto.ts";
import { Lector } from "./lector.ts";
import type { Opciones as OpcionesLector } from "./lector.ts";
import { ajustar, aLosLados, pintarCuenta } from "./linea.ts";
import { Lista } from "./lista.ts";
import { textos } from "./textos.ts";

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

export interface Opciones extends OpcionesLector {
    archivos: readonly Archivo[];
    // El que se abre ya, con el teclado en su diff: al salir de él se cierra todo.
    inicial?: Archivo | undefined;
    editar: (archivo: Archivo, linea: number | undefined) => void;
    theme: Theme;
    filasTerminal: () => number;
    borde: (texto: string) => string;
    cerrar: () => void;
}

// Dónde quedó cada cosa en el último dibujo, para el ratón.
interface Sitio {
    // La primera columna del diff; 0 si ocupa todo el ancho.
    diff: number;
    boton?: { desde: number; hasta: number } | undefined;
}

// A pantalla completa: los archivos cambiados a la izquierda y el diff del elegido
// a la derecha. El teclado está en uno de los dos.
export class Vista implements Component, Focusable {
    private readonly opciones: Opciones;
    private readonly lista: Lista;
    private readonly lector: Lector;
    private enElDiff = false;
    private enfocada = false;
    private sitio: Sitio = { diff: 0 };

    constructor(opciones: Opciones) {
        this.opciones = opciones;
        this.lista = new Lista(opciones.archivos, opciones.theme);
        this.lector = new Lector(opciones);
        if (opciones.inicial) {
            this.lista.elegir(opciones.inicial);
            this.enElDiff = true;
        }
        this.lector.mostrar(this.lista.elegido);
    }

    get focused() {
        return this.enfocada;
    }

    // El cursor se dibuja en la búsqueda.
    set focused(valor: boolean) {
        this.enfocada = valor;
        this.lista.busqueda.focused = valor && !this.enElDiff;
    }

    invalidate() {
        this.lector.olvidarColores();
    }

    handleInput(datos: string) {
        const teclas = getKeybindings();
        if (matchesKey(datos, TECLA_CAMBIOS)) {
            // Mantener pulsada la tecla que la abrió no la cierra.
            if (!isKeyRepeat(datos)) {
                this.opciones.cerrar();
            }
        } else if (teclas.matches(datos, "tui.select.pageUp")) {
            this.lector.mover(-this.lector.pagina);
        } else if (teclas.matches(datos, "tui.select.pageDown")) {
            this.lector.mover(this.lector.pagina);
        } else if (matchesKey(datos, "tab")) {
            this.editar(datos);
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
        } else {
            this.lista.escribir(datos);
            this.lector.mostrar(this.lista.elegido);
        }
    }

    private teclaDelDiff(datos: string) {
        const teclas = getKeybindings();
        if (teclas.matches(datos, "tui.select.cancel")) {
            if (this.opciones.inicial) {
                this.opciones.cerrar();
            } else {
                this.pasarAlDiff(false);
            }
        } else if (matchesKey(datos, "e")) {
            this.editar(datos);
        } else if (matchesKey(datos, "left")) {
            this.cambiar(-1);
        } else if (matchesKey(datos, "right")) {
            this.cambiar(1);
        } else if (teclas.matches(datos, "tui.select.up")) {
            this.lector.mover(-1);
        } else if (teclas.matches(datos, "tui.select.down")) {
            this.lector.mover(1);
        } else if (matchesKey(datos, "space")) {
            this.lector.mover(this.lector.pagina);
        } else if (matchesKey(datos, "home")) {
            this.lector.mover(-Infinity);
        } else if (matchesKey(datos, "end")) {
            this.lector.mover(Infinity);
        }
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        const { diff, boton } = this.sitio;
        // Con una sola columna, está la que tiene el teclado.
        const sobreElDiff = diff === 0 ? this.enElDiff : evento.x >= diff;
        const pie = evento.y === evento.height - 2;
        if (evento.type === "wheel" && evento.wheelDelta) {
            if (sobreElDiff) {
                this.lector.mover(evento.wheelDelta);
            } else {
                this.cambiar(Math.sign(evento.wheelDelta));
            }
        } else if (evento.type === "click" && evento.button === "left") {
            if (pie) {
                if (boton && evento.x >= boton.desde && evento.x < boton.hasta) {
                    this.editar();
                }
            } else if (sobreElDiff) {
                this.pasarAlDiff(this.lista.elegido !== undefined);
            } else if (this.lista.pulsar(evento.y - 1)) {
                this.lector.mostrar(this.lista.elegido);
                // Con las dos columnas, su diff ya se ve.
                this.pasarAlDiff(diff === 0);
            }
        }
        return { handled: true };
    }

    private cambiar(pasos: number) {
        this.lista.mover(pasos);
        this.lector.mostrar(this.lista.elegido);
    }

    private pasarAlDiff(valor: boolean) {
        this.enElDiff = valor;
        this.focused = this.enfocada;
    }

    private editar(tecla?: string) {
        const { elegido } = this.lista;
        // Lo que ya no está no se puede editar.
        if (elegido && elegido.tipo !== "borrado" && !(tecla && isKeyRepeat(tecla))) {
            // Por la primera línea que cambió.
            this.opciones.editar(elegido, this.lector.primeraLinea);
        }
    }

    render(ancho: number) {
        const { theme, borde, archivos } = this.opciones;
        const interior = Math.max(1, ancho - LADOS);
        const alto = Math.max(1, this.opciones.filasTerminal() - FILAS_FIJAS);
        const t = textos();
        const total = `${theme.fg("muted", `${t.archivos(archivos.length)} ·`)} ${pintarCuenta(theme, sumar(archivos))}`;
        const fila = (texto: string) => `${borde("│")} ${texto} ${borde("│")}`;
        return [
            bordeConTitulo(theme, borde, ancho, theme.fg("accent", theme.bold(t.titulo)), total),
            ...this.dibujarCuerpo(interior, alto, ancho >= COLUMNAS_PARA_DOS).map(fila),
            fila(ajustar(this.dibujarPie(interior), interior)),
            borde(`╰${"─".repeat(Math.max(0, ancho - 2))}╯`),
        ];
    }

    private dibujarCuerpo(ancho: number, alto: number, dos: boolean): string[] {
        const { lista, lector, enElDiff } = this;
        if (!dos) {
            this.sitio = { diff: 0 };
            return enElDiff ? lector.dibujar(ancho, alto, true) : lista.dibujar(ancho, alto, true);
        }
        const deLaLista = Math.max(LISTA_MINIMA, Math.min(Math.floor(ancho * PARTE_DE_LA_LISTA), LISTA_MAXIMA));
        const antes = deLaLista + SEPARADOR.length;
        this.sitio = { diff: LADOS / 2 + antes };
        const derecha = lector.dibujar(ancho - antes, alto, enElDiff);
        const separador = this.opciones.borde(SEPARADOR);
        return lista.dibujar(deLaLista, alto, !enElDiff).map((linea, i) => linea + separador + derecha[i]);
    }

    private dibujarPie(ancho: number) {
        const { theme } = this.opciones;
        const { posicion, elegido } = this.lista;
        const t = textos();
        // En la lista, las letras son de la búsqueda.
        const editar = ` ${this.enElDiff ? t.editarDiff : t.editarLista} `;
        const conBoton =
            elegido !== undefined &&
            elegido.tipo !== "borrado" &&
            visibleWidth(editar) + posicion.length + 2 <= ancho;
        const desde = LADOS / 2;
        this.sitio.boton = conBoton ? { desde, hasta: desde + visibleWidth(editar) } : undefined;
        const ocupado = conBoton ? visibleWidth(editar) + 2 : 0;
        const ayuda = this.enElDiff ? t.ayudaDiff(this.opciones.inicial !== undefined) : t.ayudaLista;
        return aLosLados(
            (conBoton ? `${theme.bg("selectedBg", theme.fg("accent", theme.bold(editar)))}  ` : "") +
                theme.fg("dim", recortar(ayuda, Math.max(0, ancho - posicion.length - 2 - ocupado), "final")),
            theme.fg("dim", posicion),
            ancho,
        );
    }
}
