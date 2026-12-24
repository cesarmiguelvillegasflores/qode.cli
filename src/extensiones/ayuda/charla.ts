import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Input,
    getKeybindings,
    getSelectPageIndex,
    isKeyRepeat,
    visibleWidth,
    wrapTextWithAnsi,
} from "@earendil-works/pi-tui";
import type { TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { crearFilas, desplazar } from "../../comun/filas.ts";
import type { Fila } from "../../comun/filas.ts";
import type { Contenido } from "../../comun/null/bocadillo.ts";
import { escapar, recortar } from "../../comun/texto.ts";
import { esTeclaAyuda } from "./tecla.ts";
import { filtrarOpciones } from "./temas.ts";
import type { Opcion } from "./temas.ts";
import { textos } from "./textos.ts";
import type { IdTema } from "./textos.ts";

// Columnas del contenido cuando null dice algo o se escribe la pregunta. Con
// solo las opciones, las que ellas necesitan.
const ANCHO_TEXTO = 56;
// Columnas entre el borde y el contenido.
const MARGEN = 3;
// Filas de la lista que se conservan antes de recortar lo que dice null.
const LISTA_MINIMA = 6;
// Y las del texto que se conservan siempre: ahí avisa de que falta un modelo.
const TEXTO_MINIMO = 2;
// Con menos filas se quita el aire entre las partes y junto a los bordes.
const FILAS_CON_AIRE = 14;

export type Eleccion = { tipo: "tema"; id: IdTema } | { tipo: "pregunta"; texto: string };

export interface OpcionesCharla {
    opciones: Opcion[];
    theme: Theme;
    // Sin modelo, null avisa en vez de empezar lo que necesita al agente: la
    // pregunta libre y las lecciones en las que el agente trabaja.
    hayModelo: () => boolean;
    necesitaModelo: (tema: IdTema) => boolean;
    entorno: NodeJS.ProcessEnv;
    alElegir: (eleccion: Eleccion) => void;
    cerrar: () => void;
}

type Color = "accent" | "text" | "muted" | "dim";

// La charla con null, dentro del globo que sale de él (Bocadillo): solo las
// opciones, por grupos, y un campo que las busca. Lo que explica lo dice al
// elegir una.
// «Preguntar otra cosa…» deja solo el campo, para escribir la pregunta.
export class Charla implements Contenido {
    private readonly o: OpcionesCharla;
    private readonly busqueda: Input;
    private readonly pregunta: Input;
    private modo: "temas" | "pregunta" = "temas";
    private elementos: Opcion[];
    private filas: Fila<Opcion>[];
    private elegido = 0;
    private inicio = 0;
    private alto = 1;
    private aviso: string | undefined;
    // En qué línea de lo dibujado empieza la lista, para los clics.
    private filaLista = 0;
    private _focused = false;

    constructor(opciones: OpcionesCharla) {
        this.o = opciones;
        const t = textos();
        const tenue = (texto: string) => opciones.theme.fg("muted", texto);
        const prompt = opciones.theme.fg("accent", "› ");
        this.busqueda = new Input({ prompt, placeholder: t.buscar, placeholderStyle: tenue });
        this.pregunta = new Input({
            prompt,
            placeholder: t.escribir,
            placeholderStyle: tenue,
        });
        this.elementos = opciones.opciones;
        this.filas = crearFilas(this.elementos, true);
    }

    get focused() {
        return this._focused;
    }

    set focused(valor: boolean) {
        this._focused = valor;
        this.busqueda.focused = valor && this.modo === "temas";
        this.pregunta.focused = valor && this.modo === "pregunta";
    }

    // Lo que dice null ahora. Mientras se elige, nada: habla al elegir.
    textoDelGlobo() {
        return this.aviso ?? (this.modo === "pregunta" ? textos().preguntaLibre : "");
    }

    // Con solo las opciones, el globo se ciñe a la línea más larga, para que
    // quede el mismo margen a los dos lados. Al buscar no cambia.
    get ancho() {
        if (this.textoDelGlobo() !== "") {
            return ANCHO_TEXTO;
        }
        const lineas = [textos().ayuda, ...this.o.opciones.flatMap(({ grupo, titulo }) => [grupo, titulo])];
        return Math.max(...lineas.map(visibleWidth)) + 2 * MARGEN;
    }

    dibujar(ancho: number, alto: number) {
        const t = textos();
        const vacia = " ".repeat(ancho);
        const aire = alto < FILAS_CON_AIRE ? [] : [vacia];
        // Cada parte con aire detrás, y el de arriba.
        const partes = (...lista: string[][]) => [
            ...aire,
            ...lista.filter((parte) => parte.length > 0).flatMap((parte) => [...parte, ...aire]),
        ];
        if (this.modo === "pregunta") {
            return partes(
                this.dibujarTexto(ancho, alto - 2 - 4 * aire.length),
                [this.dibujarCampo(ancho, "")],
                [this.linea(ancho, t.ayudaPregunta, "dim")],
            );
        }

        // Quitando el campo, el pie y el aire.
        const libre = alto - 2 - 4 * aire.length;
        const total = Math.min(crearFilas(this.o.opciones, true).length, libre);
        // El aviso ocupa el sitio de parte de la lista: el globo no crece.
        const dicho = this.dibujarTexto(
            ancho,
            Math.max(libre - LISTA_MINIMA, Math.min(TEXTO_MINIMO, libre - 1)) - aire.length,
        );
        this.alto = Math.max(1, total - (dicho.length > 0 ? dicho.length + aire.length : 0));
        this.inicio = desplazar(this.filas, this.elegido, this.inicio, this.alto);

        const visibles = this.filas.slice(this.inicio, this.inicio + this.alto);
        const lista = visibles.map((fila) => this.dibujarFila(fila, ancho));
        while (lista.length < this.alto) {
            lista.push(vacia);
        }
        // Solo si no se ven todas.
        const cuenta = this.filas.length > this.alto ? `${this.elegido + 1}/${this.elementos.length}` : "";
        this.filaLista = aire.length + (dicho.length > 0 ? dicho.length + aire.length : 0);
        return partes(dicho, lista, [this.dibujarCampo(ancho, cuenta)], [this.linea(ancho, t.ayuda, "dim")]);
    }

    handleInput(datos: string) {
        if (this.modo === "pregunta") {
            this.teclaEnPregunta(datos);
        } else {
            this.teclaEnTemas(datos);
        }
    }

    handleMouse(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (this.modo !== "temas") {
            return { handled: true };
        }
        if (evento.type === "wheel" && evento.wheelDelta) {
            this.elegir(this.elegido + Math.sign(evento.wheelDelta));
            return { handled: true };
        }
        if (evento.button !== "left" || (evento.type !== "press" && evento.type !== "click")) {
            return undefined;
        }
        const y = evento.y - this.filaLista;
        const fila = y >= 0 && y < this.alto ? this.filas[this.inicio + y] : undefined;
        if (fila?.tipo === "elemento") {
            this.elegir(fila.indice);
            if (evento.type === "click") {
                this.usar();
            }
        }
        return { handled: true };
    }

    private teclaEnTemas(datos: string) {
        const teclas = getKeybindings();
        const ultimo = this.elementos.length - 1;
        const pagina = getSelectPageIndex(teclas, datos, this.elegido, this.elementos.length, this.alto);
        if (esTeclaAyuda(datos, this.busqueda.getValue() === "", this.o.entorno)) {
            // Mantener pulsada la tecla que lo abrió no lo cierra.
            if (!isKeyRepeat(datos)) {
                this.o.cerrar();
            }
        } else if (teclas.matches(datos, "tui.select.cancel")) {
            this.o.cerrar();
        } else if (teclas.matches(datos, "tui.select.confirm")) {
            this.usar();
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

    private teclaEnPregunta(datos: string) {
        const teclas = getKeybindings();
        if (teclas.matches(datos, "tui.select.cancel")) {
            this.cambiarModo("temas");
        } else if (teclas.matches(datos, "tui.input.submit")) {
            const texto = this.pregunta.getValue().trim();
            if (texto === "") {
                return;
            }
            if (this.o.hayModelo()) {
                this.o.alElegir({ tipo: "pregunta", texto });
            } else {
                this.aviso = textos().sinModelo;
            }
        } else {
            this.pregunta.handleInput(datos);
        }
    }

    private usar() {
        const opcion = this.elementos[this.elegido];
        if (opcion === undefined) {
            return;
        }
        if (opcion.id === "otra") {
            // Lo buscado sin resultados suele ser ya la pregunta.
            const buscado = this.busqueda.getValue().trim();
            if (this.elementos.length === 1 && buscado !== "") {
                this.pregunta.setValue(buscado);
            }
            this.cambiarModo("pregunta");
        } else if (!this.o.necesitaModelo(opcion.id) || this.o.hayModelo()) {
            this.o.alElegir({ tipo: "tema", id: opcion.id });
        } else {
            this.aviso = textos().sinModelo;
        }
    }

    private cambiarModo(modo: "temas" | "pregunta") {
        this.modo = modo;
        this.aviso = undefined;
        this.focused = this._focused;
    }

    private elegir(indice: number) {
        this.elegido = Math.max(0, Math.min(indice, this.elementos.length - 1));
        this.aviso = undefined;
    }

    private filtrar() {
        this.elementos = filtrarOpciones(this.o.opciones, this.busqueda.getValue());
        this.filas = crearFilas(this.elementos, this.elementos === this.o.opciones);
        this.elegido = 0;
        this.inicio = 0;
        this.aviso = undefined;
    }

    private pintar(color: Color, texto: string) {
        return this.o.theme.fg(color, texto);
    }

    // Lo que dice null, en `alto` filas como mucho: si no cabe, se corta.
    private dibujarTexto(ancho: number, alto: number) {
        const interior = ancho - 2 * MARGEN;
        const texto = this.textoDelGlobo();
        if (interior < 1 || alto < 1 || texto === "") {
            return [];
        }
        let lineas = wrapTextWithAnsi(escapar(texto).replace(/\s+/g, " "), interior);
        if (lineas.length > alto) {
            lineas = lineas.slice(0, alto);
            lineas[alto - 1] = recortar(`${lineas[alto - 1]!} …`, interior, "final");
        }
        return lineas.map((linea) => this.linea(ancho, linea, this.aviso === undefined ? "text" : "accent"));
    }

    // La búsqueda, con la cuenta a la derecha, o el campo de la pregunta.
    private dibujarCampo(ancho: number, cuenta: string) {
        const interior = ancho - 2 * MARGEN;
        if (interior < 1) {
            return " ".repeat(ancho);
        }
        const margen = " ".repeat(MARGEN);
        const entrada = this.modo === "pregunta" ? this.pregunta : this.busqueda;
        // Con sitio para escribir; si no, sin cuenta.
        const lado = cuenta !== "" && interior >= cuenta.length + 12 ? ` ${cuenta}` : "";
        return margen + entrada.render(interior - lado.length)[0] + this.pintar("dim", lado) + margen;
    }

    private dibujarFila(fila: Fila<Opcion>, ancho: number) {
        const { theme } = this.o;
        if (fila.tipo === "vacia") {
            return " ".repeat(ancho);
        }
        if (fila.tipo === "grupo") {
            return theme.bold(this.linea(ancho, fila.texto, "accent"));
        }
        const interior = Math.max(0, ancho - 2 * MARGEN);
        const titulo = recortar(fila.elemento.titulo, interior, "final");
        const relleno = " ".repeat(Math.max(0, interior - visibleWidth(titulo)));
        const margen = " ".repeat(Math.min(MARGEN, Math.floor(ancho / 2)));
        const resto = " ".repeat(Math.max(0, ancho - 2 * margen.length - interior));
        if (fila.indice !== this.elegido) {
            return margen + this.pintar("text", titulo) + relleno + margen + resto;
        }
        const hueco = margen.length > 1 ? " " : "";
        const linea =
            (hueco !== "" ? this.pintar("accent", "▌") + margen.slice(2) : margen) +
            this.pintar("text", theme.bold(titulo)) +
            relleno +
            margen.slice(hueco.length) +
            resto;
        // La marca y el fondo no tocan el borde.
        return hueco + theme.bg("selectedBg", linea) + hueco;
    }

    // Una línea del ancho del globo con un texto a la izquierda.
    private linea(ancho: number, contenido: string, color: Color) {
        const interior = ancho - 2 * MARGEN;
        if (interior < 1) {
            return " ".repeat(Math.max(0, ancho));
        }
        const texto = recortar(contenido, interior, "final");
        const margen = " ".repeat(MARGEN);
        return margen + this.pintar(color, texto) + " ".repeat(interior - visibleWidth(texto)) + margen;
    }
}
