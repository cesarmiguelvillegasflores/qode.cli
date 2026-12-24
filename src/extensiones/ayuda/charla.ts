import type { Theme } from "@earendil-works/pi-coding-agent";
import {
    Input,
    getKeybindings,
    getSelectPageIndex,
    isKeyRepeat,
    visibleWidth,
    wrapTextWithAnsi,
} from "@earendil-works/pi-tui";
import type { Component, Focusable, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { crearFilas, desplazar } from "../../comun/filas.ts";
import type { Fila } from "../../comun/filas.ts";
import {
    RAYA_ABAJO,
    RAYA_ARRIBA,
    RAYA_DERECHA,
    RAYA_IZQUIERDA,
    enmarcar,
    ladoDelMarco,
} from "../../comun/marco.ts";
import { pintarCon } from "../../comun/papeles.ts";
import { ANCHO_PET, PET } from "../../comun/pet.ts";
import { escapar, recortar } from "../../comun/texto.ts";
import { esTeclaAyuda } from "./tecla.ts";
import { filtrarOpciones } from "./temas.ts";
import type { Opcion } from "./temas.ts";
import { textos } from "./textos.ts";
import type { IdTema } from "./textos.ts";

// Espacio entre el borde y el texto.
const MARGEN = 3;
// Entre la mascota y el globo.
const HUECO_GLOBO = 1;
// La fila del globo donde va la colita que apunta a la mascota.
const FILA_COLITA = 2;
// Parte de la terminal que ocupa como mucho.
const ALTO_MAXIMO = 0.8;
// Filas de la lista que deben caber para mostrar a null; si no, solo el globo.
const LISTA_MINIMA = 6;
// Con menos filas se quita el aire entre el borde y el contenido.
const FILAS_CON_AIRE = 20;

const CERRAR = "esc";

export type Eleccion = { tipo: "tema"; id: IdTema } | { tipo: "pregunta"; texto: string };

export interface OpcionesCharla {
    opciones: Opcion[];
    theme: Theme;
    // Filas de la terminal, que pueden cambiar con el panel abierto.
    filasTerminal: () => number;
    // El del editor.
    borde: (texto: string) => string;
    // Sin modelo, null avisa en vez de empezar lo que necesita al agente: la
    // pregunta libre y las lecciones en las que el agente trabaja.
    hayModelo: () => boolean;
    necesitaModelo: (tema: IdTema) => boolean;
    entorno: NodeJS.ProcessEnv;
    alElegir: (eleccion: Eleccion) => void;
    cerrar: () => void;
}

type Color = "accent" | "borderAccent" | "text" | "muted" | "dim";

// La charla con null: arriba la mascota con un globo, debajo los temas por
// grupos con búsqueda. «Preguntar otra cosa…» cambia la búsqueda por un campo
// para escribir la pregunta, sin cerrar el panel.
export class Charla implements Component, Focusable {
    private readonly o: OpcionesCharla;
    private readonly busqueda: Input;
    private readonly pregunta: Input;
    private modo: "temas" | "pregunta" = "temas";
    private elementos: Opcion[];
    private filas: Fila<Opcion>[];
    private elegido = 0;
    private inicio = 0;
    private alto = 1;
    // Hasta que el usuario se mueve, null saluda.
    private movido = false;
    private aviso: string | undefined;
    // Dónde empieza la lista en lo dibujado, para los clics.
    private filaLista = 0;
    private _focused = false;

    constructor(opciones: OpcionesCharla) {
        this.o = opciones;
        const t = textos();
        const tenue = (texto: string) => opciones.theme.fg("muted", texto);
        this.busqueda = new Input({ prompt: "", placeholder: t.buscar, placeholderStyle: tenue });
        this.pregunta = new Input({
            prompt: opciones.theme.fg("accent", "› "),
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

    invalidate() {}

    // Lo que dice null ahora.
    textoDelGlobo() {
        const t = textos();
        if (this.aviso !== undefined) {
            return this.aviso;
        }
        if (this.modo === "pregunta") {
            return t.preguntaLibre;
        }
        const opcion = this.elementos[this.elegido];
        if (!this.movido || opcion === undefined || opcion.id === "otra") {
            return t.saludo;
        }
        return t.temas[opcion.id].resumen;
    }

    render(anchoTotal: number) {
        const ancho = anchoTotal - 2 * ladoDelMarco(anchoTotal);
        const interior = Math.max(0, ancho - 2 * MARGEN);
        const terminal = this.o.filasTerminal();
        const aire = terminal < FILAS_CON_AIRE ? 0 : 1;
        // Bordes, aire, el hueco bajo la cabecera, la búsqueda, el hueco bajo
        // ella, el hueco sobre el pie y el pie.
        const fijas = 2 + 2 * aire + 5;
        const maximo = Math.min(terminal, Math.max(Math.floor(terminal * ALTO_MAXIMO), LISTA_MINIMA + fijas));
        const total = crearFilas(this.o.opciones, true).length;
        // Lo que puede ocupar la cabecera sin dejar la lista con menos filas
        // de las que necesita.
        const libre = maximo - fijas - Math.min(LISTA_MINIMA, total);

        let cabecera = this.cabecera(interior, true);
        if (cabecera.length > libre) {
            cabecera = this.cabecera(interior, false, Math.max(0, libre));
        }
        this.alto = Math.max(1, Math.min(total, maximo - fijas - cabecera.length));
        this.inicio = desplazar(this.filas, this.elegido, this.inicio, this.alto);

        const vacia = " ".repeat(ancho);
        const margen = " ".repeat(Math.min(MARGEN, Math.floor(ancho / 2)));
        const conMargen = (linea: string) =>
            margen + linea + " ".repeat(Math.max(0, ancho - 2 * margen.length - visibleWidth(linea))) + margen;

        const visibles = this.filas.slice(this.inicio, this.inicio + this.alto);
        const lista = visibles.map((fila) => this.dibujarFila(fila, ancho));
        if (visibles.length === 0) {
            lista.push(this.linea(ancho, textos().sinResultados, "", "muted"));
        }
        while (lista.length < this.alto) {
            lista.push(vacia);
        }

        const t = textos();
        const enPregunta = this.modo === "pregunta";
        const pie = enPregunta
            ? this.linea(ancho, t.ayudaPregunta, "", "dim")
            : this.linea(
                  ancho,
                  t.ayuda,
                  this.elementos.length === 0 ? "" : `${this.elegido + 1}/${this.elementos.length}`,
                  "dim",
              );
        const lineasAire = aire ? [vacia] : [];
        const arriba = [
            ...lineasAire,
            ...cabecera.map(conMargen),
            vacia,
            this.dibujarCampo(ancho),
            vacia,
        ];
        // El borde de arriba es la fila 0.
        this.filaLista = 1 + arriba.length;
        return enmarcar([...arriba, ...lista, vacia, pie, ...lineasAire], anchoTotal, this.o.borde);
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
        this.movido = true;
        this.aviso = undefined;
    }

    private filtrar() {
        this.elementos = filtrarOpciones(this.o.opciones, this.busqueda.getValue());
        this.filas = crearFilas(this.elementos, this.elementos === this.o.opciones);
        this.elegido = 0;
        this.inicio = 0;
        this.movido = true;
        this.aviso = undefined;
    }

    private pintar(color: Color, texto: string) {
        return this.o.theme.fg(color, texto);
    }

    // null a la izquierda y el globo a su derecha, o solo el globo si no hay
    // sitio. Cada línea mide como mucho `ancho`, sin márgenes.
    private cabecera(ancho: number, conMascota: boolean, alto = Infinity) {
        const mascota = conMascota && ancho >= ANCHO_PET + HUECO_GLOBO + 12;
        const izquierda = mascota ? ANCHO_PET + HUECO_GLOBO : 0;
        const globo = this.globo(ancho - izquierda, mascota, alto);
        if (!mascota) {
            return globo;
        }
        const filas = Math.max(PET.length, globo.length);
        // null, centrada en vertical respecto al globo.
        const arriba = Math.max(0, Math.floor((globo.length - PET.length) / 2));
        const lineas: string[] = [];
        for (let i = 0; i < filas; i++) {
            const pet = PET[i - arriba];
            const parte = pet === undefined ? " ".repeat(ANCHO_PET) : pintarCon(this.o.theme, "logo", pet);
            lineas.push(parte + " ".repeat(HUECO_GLOBO) + (globo[i] ?? ""));
        }
        return lineas;
    }

    // El globo, con borde redondeado y, si habla null, la colita (◀) hacia ella.
    // Si no cabe en `alto` filas, se corta el texto; con menos de tres, no hay globo.
    private globo(ancho: number, colita: boolean, alto: number) {
        const lado = colita ? 1 : 0;
        // La colita, los dos bordes y un espacio a cada lado.
        const texto = ancho - lado - 4;
        if (texto < 1 || alto < 3) {
            return [];
        }
        let lineas = wrapTextWithAnsi(escapar(this.textoDelGlobo()).replace(/\s+/g, " "), texto);
        if (lineas.length > alto - 2) {
            lineas = lineas.slice(0, alto - 2);
            lineas[lineas.length - 1] = recortar(`${lineas.at(-1)!} …`, texto, "final");
        }
        const borde = (s: string) => this.pintar("borderAccent", s);
        const color: Color = this.aviso === undefined ? "text" : "accent";
        const cuerpo = [
            ` ${borde(RAYA_ARRIBA.repeat(texto + 2))} `,
            ...lineas.map(
                (linea) =>
                    borde(`${RAYA_IZQUIERDA} `) +
                    this.pintar(color, linea) +
                    " ".repeat(Math.max(0, texto - visibleWidth(linea))) +
                    borde(` ${RAYA_DERECHA}`),
            ),
            ` ${borde(RAYA_ABAJO.repeat(texto + 2))} `,
        ];
        if (!colita) {
            return cuerpo;
        }
        const fila = Math.min(FILA_COLITA, cuerpo.length - 2);
        return cuerpo.map((linea, i) => (i === fila ? borde("◀") : " ") + linea);
    }

    // La búsqueda, o el campo de la pregunta.
    private dibujarCampo(ancho: number) {
        const interior = ancho - 2 * MARGEN;
        const campo = interior - CERRAR.length - 1;
        if (campo < 1) {
            return " ".repeat(ancho);
        }
        const margen = " ".repeat(MARGEN);
        const entrada = this.modo === "pregunta" ? this.pregunta : this.busqueda;
        return margen + entrada.render(campo)[0] + " " + this.pintar("muted", CERRAR) + margen;
    }

    private dibujarFila(fila: Fila<Opcion>, ancho: number) {
        const { theme } = this.o;
        if (fila.tipo === "vacia") {
            return " ".repeat(ancho);
        }
        if (fila.tipo === "grupo") {
            return theme.bold(this.linea(ancho, fila.texto, "", "accent"));
        }
        const interior = Math.max(0, ancho - 2 * MARGEN);
        const titulo = recortar(fila.elemento.titulo, interior, "final");
        const relleno = " ".repeat(Math.max(0, interior - visibleWidth(titulo)));
        const margen = " ".repeat(Math.min(MARGEN, Math.floor(ancho / 2)));
        const resto = " ".repeat(Math.max(0, ancho - 2 * margen.length - interior));
        // En la pregunta, la lista queda de fondo, sin elegido.
        const elegida = this.modo === "temas" && fila.indice === this.elegido;
        if (!elegida) {
            const color: Color = this.modo === "temas" ? "text" : "dim";
            return margen + this.pintar(color, titulo) + relleno + margen + resto;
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

    // Una línea del ancho del panel con un texto a cada lado.
    private linea(ancho: number, izquierda: string, derecha: string, color: Color) {
        const interior = ancho - 2 * MARGEN;
        if (interior < 1 || izquierda === "") {
            return " ".repeat(Math.max(0, ancho));
        }
        const texto = recortar(izquierda, interior, "final");
        const libre = interior - visibleWidth(texto);
        const lado = visibleWidth(derecha) < libre ? derecha : "";
        const margen = " ".repeat(MARGEN);
        return margen + this.pintar(color, texto + " ".repeat(libre - visibleWidth(lado)) + lado) + margen;
    }
}
