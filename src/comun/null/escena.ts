import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type {
    Component,
    OverlayHandle,
    OverlayOptions,
    TUI,
    TuiMouseEvent,
    TuiMouseEventResult,
} from "@earendil-works/pi-tui";
import { ANCHO_PET } from "../pet.ts";
import type { EstadoTarjeta, Zona } from "../zonas.ts";
import { dibujarGlobo } from "./globo.ts";
import type { BotonGlobo, Pie } from "./globo.ts";
import {
    ALTO_MASCOTA,
    DURACION_VIAJE,
    flotacion,
    interpolar,
    lineasMascota,
    medidaBloque,
    posicionGlobo,
    ubicar,
} from "./movimiento.ts";
import type { Medida, Pantalla, Punto } from "./movimiento.ts";
import { marco } from "./piezas.ts";
import type { Pieza } from "./piezas.ts";
import { desmarcar, marcar } from "./transparencia.ts";

// Unos 20 fotogramas por segundo, solo mientras null está en escena.
export const FOTOGRAMA = 50;

// Columnas que necesita null con su globo para ponerse al lado de un panel:
// como mínimo (con un globo estrecho) y lo que conviene reservarle.
export const MINIMO_AL_LADO = ANCHO_PET + 1 + 21;
export const RESERVA_AL_LADO = ANCHO_PET + 1 + 33;

// Lo que null explica en un momento dado.
export interface Escenario {
    texto: string;
    pie: Pie;
    // Lo que se explica: null va junto a ella y la enmarca.
    zona?: Zona;
    // Se señala sin marco (el logo, que ya destaca solo).
    sinMarco?: boolean;
    // null y el globo van debajo de esta otra zona, para no taparla, aunque
    // tengan que tapar lo de abajo; en horizontal, centrados con `zona`.
    debajoDe?: Zona;
    // null se pone junto a esta zona en vez de junto a `zona`, que sigue
    // enmarcada: por ejemplo, debajo de un menú abierto.
    junto?: Zona;
    // null se pone al lado de esta zona (un panel abierto), a su izquierda o
    // a su derecha, con el globo estrecho si hace falta. Si no cabe, va
    // debajo o encima, como con `junto`.
    alLado?: Zona;
    // Sin zona, dónde se pone: en el centro (por defecto), arriba a la
    // derecha o abajo en el centro.
    lugar?: "centro" | "arriba" | "abajo";
    // El globo resalta: null tiene el teclado.
    destacado?: boolean;
}

export interface OpcionesEscena {
    tui: TUI;
    tema: () => Theme;
    // Lo que se muestra ahora. Se pide en cada fotograma; sin escenario
    // (por ejemplo, mientras se esperan las zonas) no se dibuja nada.
    escenario: () => Escenario | undefined;
    // La mascota de la tarjeta del inicio, si está en pantalla: null sale de
    // ella al empezar y vuelve a ella al terminar.
    casa?: () => Zona | undefined;
    // Dice al inicio cómo dibujar la tarjeta mientras null está fuera.
    avisarTarjeta?: (estado: EstadoTarjeta) => void;
    // Al terminar, se cierre o vuelva a casa.
    alCerrar?: () => void;
    // Un clic en un botón del pie del globo (Pie.acciones). Pi solo manda el
    // puntero en pantalla completa, y lo manda al overlay que está encima
    // aunque no tenga el foco: el menú abierto sigue con el teclado.
    alPulsar?: (accion: string) => void;
}

// Un overlay sin foco cuyas líneas y posición cambian en cada fotograma: Pi
// guarda las opciones por referencia, así que basta con cambiarlas.
interface Capa {
    opciones: OverlayOptions;
    handle: OverlayHandle;
    lineas: string[];
}

type Raton = (evento: TuiMouseEvent) => TuiMouseEventResult | undefined;

function abrirCapa(tui: TUI, oculta = false, raton?: Raton): Capa {
    const opciones: OverlayOptions = { row: 0, col: 0, width: 1, nonCapturing: true };
    const capa = { opciones, lineas: [] as string[] } as Capa;
    const componente: Component = {
        render: () => capa.lineas,
        invalidate() {},
        ...(raton && { handleMouse: raton }),
    };
    capa.handle = tui.showOverlay(componente, opciones);
    capa.handle.setHidden(oculta);
    return capa;
}

function mover(capa: Capa, punto: Punto, lineas: string[]) {
    capa.opciones.row = punto.fila;
    capa.opciones.col = punto.col;
    capa.opciones.width = Math.max(1, ...lineas.map(visibleWidth));
    capa.lineas = lineas;
}

const iguales = (a: Punto, b: Punto) => a.fila === b.fila && a.col === b.col;

// Con el dibujo del inicio en pantalla, null sale de él al empezar
// («saliendo»), explica mientras «qode.cli» queda solo y centrado, y vuelve a
// él al terminar («volviendo»).
type Fase = "saliendo" | "explicando" | "volviendo";

// null en escena: flota sobre la pantalla, viaja junto a lo que explica, lo
// enmarca y habla en un globo. Son overlays sin foco, así que no toma las
// teclas: quien la usa decide cuándo cambia el escenario.
export class Escena {
    private readonly o: OpcionesEscena;
    private readonly comienzo = Date.now();
    private readonly reloj: ReturnType<typeof setInterval>;
    private fase: Fase = "explicando";
    private casa: Zona | undefined;
    private preparada = false;
    private desde: Punto | undefined;
    private hasta: Punto | undefined;
    private inicioViaje = 0;
    private dibujado = "";
    private clavePiezas = "";
    private ultimasPiezas: Pieza[] = [];
    private piezas: OverlayHandle[] = [];
    private mascota: Capa;
    private globo: Capa;
    private cerrada = false;
    // Los botones del globo tal como se dibujó por última vez, y si se ve.
    private botones: BotonGlobo[] = [];
    private globoVisible = false;
    // Las líneas de null y del globo que se componen con transparencia.
    private marcadas: string[] = [];

    constructor(opciones: OpcionesEscena) {
        this.o = opciones;
        this.mascota = abrirCapa(opciones.tui, true);
        this.globo = abrirCapa(opciones.tui, true, (evento) => this.ratonEnGlobo(evento));
        // El primer fotograma lo pide quien la crea, cuando ya puede dar su
        // escenario.
        this.reloj = setInterval(() => this.actualizar(), FOTOGRAMA);
        this.reloj.unref();
    }

    get abierta() {
        return !this.cerrada;
    }

    get volviendo() {
        return this.fase === "volviendo";
    }

    // Para el siguiente fotograma: la pantalla se volvió a dibujar entera.
    invalidar() {
        this.dibujado = "";
        this.clavePiezas = "";
    }

    // Vuelve a abrir sus overlays para quedar delante de los que se abrieron
    // después, como un menú.
    alFrente() {
        if (this.cerrada) {
            return;
        }
        const { tui } = this.o;
        for (const capa of [this.mascota, this.globo]) {
            capa.handle.hide();
        }
        this.mascota = abrirCapa(tui, true);
        this.globo = abrirCapa(tui, true, (evento) => this.ratonEnGlobo(evento));
        const piezas = this.ultimasPiezas;
        this.clavePiezas = "";
        this.ponerPiezas(piezas);
        this.dibujado = "";
        this.actualizar();
    }

    actualizar(ahora = Date.now()) {
        if (this.cerrada) {
            return;
        }
        const { tui } = this.o;
        const escenario = this.o.escenario();
        if (!escenario) {
            return;
        }
        const pantalla = { filas: tui.terminal.rows, columnas: tui.terminal.columns };
        // La primera vez que se dibuja: si está la mascota del inicio, null
        // aparece sobre ella y el inicio deja su hueco.
        if (!this.preparada) {
            this.preparada = true;
            this.casa = this.o.casa?.();
            if (this.casa) {
                this.fase = "saliendo";
                this.desde = this.hasta = this.puntoCasa(pantalla);
                this.inicioViaje = ahora - DURACION_VIAJE;
                this.o.avisarTarjeta?.("sin-mascota");
            }
        }

        const tema = this.o.tema();
        const lado = escenario.alLado ? ladoLibre(escenario.alLado, pantalla) : undefined;
        let botones: BotonGlobo[] = [];
        const dibujar = (anchoTexto?: number) =>
            dibujarGlobo(
                escenario.texto,
                escenario.pie,
                (lado?.columnas ?? pantalla.columnas) - ANCHO_PET - 1,
                (color, texto) => tema.fg(color, texto),
                anchoTexto,
                { ...(escenario.destacado && { destacado: true }), botones: (botones = []) },
            );
        const medir = (lineas: string[]) =>
            medidaBloque({ ancho: Math.max(0, ...lineas.map(visibleWidth)), alto: lineas.length });
        let lineasGlobo = dibujar();
        let bloque = medir(lineasGlobo);
        // Si no cabe debajo de su ancla, el globo se ensancha para ocupar
        // menos filas.
        const ancla = escenario.debajoDe;
        if (ancla && bloque.alto > pantalla.filas - ancla.fila - ancla.alto) {
            lineasGlobo = dibujar(pantalla.columnas);
            bloque = medir(lineasGlobo);
        }
        const destino =
            this.fase === "volviendo"
                ? this.puntoCasa(pantalla)
                : ubicarEscenario(escenario, bloque, pantalla);
        if (!this.hasta || !this.desde) {
            this.desde = this.hasta = destino;
            this.inicioViaje = ahora - DURACION_VIAJE;
        } else if (!iguales(destino, this.hasta)) {
            this.desde = interpolar(this.desde, this.hasta, (ahora - this.inicioViaje) / DURACION_VIAJE);
            this.hasta = destino;
            this.inicioViaje = ahora;
        }
        const viajando = ahora - this.inicioViaje < DURACION_VIAJE;
        const posicion = interpolar(this.desde, this.hasta, (ahora - this.inicioViaje) / DURACION_VIAJE);

        if (!viajando && this.fase === "volviendo") {
            // Ya está sobre su dibujo: el inicio vuelve a pintarlo.
            this.cerrar();
            return;
        }
        if (!viajando && this.fase === "saliendo") {
            this.fase = "explicando";
            this.o.avisarTarjeta?.("solo-logo");
        }

        // Al volver se posa en reposo, como está en el dibujo.
        const subida = this.fase === "volviendo" ? 0 : flotacion(ahora - this.comienzo);
        mover(
            this.mascota,
            posicion,
            lineasMascota(subida).map((l) => tema.fg("accent", l)),
        );
        mover(this.globo, posicionGlobo(this.hasta), lineasGlobo);
        // Fuera de la silueta de null y del borde del globo se ve lo de debajo.
        desmarcar(tui, this.marcadas);
        this.marcadas = [...marcar(tui, this.mascota.lineas), ...marcar(tui, lineasGlobo)];
        this.botones = botones;
        // El globo y el marco, solo mientras null explica algo.
        const explicando = this.fase === "explicando" && !viajando;
        this.ponerPiezas(
            escenario.zona && this.fase === "explicando" && !escenario.sinMarco
                ? marco(escenario.zona, pantalla.filas, pantalla.columnas)
                : [],
        );

        const clave = JSON.stringify([
            this.mascota.opciones,
            this.mascota.lineas,
            this.globo.opciones,
            lineasGlobo,
            explicando,
        ]);
        this.globoVisible = explicando;
        if (clave !== this.dibujado) {
            this.dibujado = clave;
            this.mascota.handle.setHidden(false);
            this.globo.handle.setHidden(!explicando);
            tui.requestRender();
        }
    }

    // Termina: si null salió del inicio, antes vuelve a su dibujo, con
    // «qode.cli» otra vez en su sitio.
    volver() {
        if (this.cerrada || this.fase === "volviendo") {
            return;
        }
        // Si la tarjeta ya no se ve (la conversación la desplazó), no hay
        // adónde volver.
        if (!this.casa || (this.o.casa && !this.o.casa())) {
            this.cerrar();
            return;
        }
        this.fase = "volviendo";
        this.o.avisarTarjeta?.("sin-mascota");
        this.actualizar();
    }

    // Quita todo en el acto.
    cerrar() {
        if (this.cerrada) {
            return;
        }
        this.cerrada = true;
        clearInterval(this.reloj);
        for (const handle of [this.mascota.handle, this.globo.handle, ...this.piezas]) {
            handle.hide();
        }
        desmarcar(this.o.tui, this.marcadas);
        this.marcadas = [];
        if (this.casa) {
            this.o.avisarTarjeta?.("completa");
        }
        this.o.alCerrar?.();
    }

    // Un clic en un botón del pie. Se atiende al soltar (Pi lo manda como
    // «click»); al pulsar solo se dice que es nuestro, para recibir el clic.
    private ratonEnGlobo(evento: TuiMouseEvent): TuiMouseEventResult | undefined {
        if (!this.globoVisible || evento.button !== "left") {
            return undefined;
        }
        const boton = this.botones.find(
            ({ fila, col, ancho }) => evento.y === fila && evento.x >= col && evento.x < col + ancho,
        );
        if (!boton || (evento.type !== "press" && evento.type !== "click")) {
            return undefined;
        }
        if (evento.type === "click") {
            this.o.alPulsar?.(boton.accion);
        }
        return { handled: true };
    }

    private ponerPiezas(nuevas: Pieza[]) {
        const clave = JSON.stringify(nuevas);
        if (clave === this.clavePiezas) {
            return;
        }
        this.clavePiezas = clave;
        this.ultimasPiezas = nuevas;
        for (const handle of this.piezas) {
            handle.hide();
        }
        const tema = this.o.tema();
        this.piezas = nuevas.map((pieza) => {
            const capa = abrirCapa(this.o.tui);
            mover(
                capa,
                pieza,
                pieza.lineas.map((l) => tema.fg("borderAccent", l)),
            );
            return capa.handle;
        });
    }

    // null justo sobre su dibujo en la tarjeta del inicio.
    private puntoCasa(pantalla: Pantalla) {
        const zona = this.o.casa?.() ?? this.casa!;
        return ubicar(zona, true, { ancho: ANCHO_PET, alto: ALTO_MASCOTA }, pantalla);
    }
}

function limitar(valor: number, maximo: number) {
    return Math.max(0, Math.min(valor, maximo));
}

// Dónde va el bloque de null y el globo.
export function ubicarEscenario(escenario: Escenario, bloque: Medida, pantalla: Pantalla): Punto {
    const { zona, debajoDe, junto, alLado, lugar = "centro" } = escenario;
    if (alLado) {
        const lado = ladoLibre(alLado, pantalla);
        if (!lado) {
            return ubicar(alLado, false, bloque, pantalla);
        }
        // A la altura de la parte de arriba del panel, donde se busca.
        const fila = limitar(alLado.fila, pantalla.filas - bloque.alto);
        const col =
            lado.lado === "izquierda"
                ? Math.max(0, alLado.col - 1 - bloque.ancho)
                : alLado.col + alLado.ancho + 1;
        return { fila, col };
    }
    if (junto) {
        return ubicar(junto, false, bloque, pantalla);
    }
    if (zona) {
        const junto = ubicar(zona, false, bloque, pantalla);
        if (!debajoDe) {
            return junto;
        }
        // Debajo del ancla, pero centrado con su propia zona.
        const debajo = ubicar(debajoDe, false, bloque, pantalla, true);
        return { fila: debajo.fila, col: junto.col };
    }
    if (lugar === "arriba") {
        // Bajo la barra superior, a la derecha.
        return {
            fila: limitar(1, pantalla.filas - bloque.alto),
            col: limitar(pantalla.columnas - bloque.ancho - 1, pantalla.columnas - bloque.ancho),
        };
    }
    if (lugar === "abajo") {
        return {
            fila: limitar(pantalla.filas - bloque.alto, pantalla.filas - bloque.alto),
            col: limitar(Math.floor((pantalla.columnas - bloque.ancho) / 2), pantalla.columnas - bloque.ancho),
        };
    }
    return ubicar(undefined, false, bloque, pantalla);
}

// El lado de una zona donde cabe null con su globo, y cuántas columnas tiene:
// la izquierda si cabe, si no la derecha.
export function ladoLibre(
    zona: Zona,
    pantalla: Pantalla,
): { lado: "izquierda" | "derecha"; columnas: number } | undefined {
    const izquierda = zona.col - 1;
    const derecha = pantalla.columnas - (zona.col + zona.ancho) - 1;
    if (izquierda >= MINIMO_AL_LADO) {
        return { lado: "izquierda", columnas: izquierda };
    }
    if (derecha >= MINIMO_AL_LADO) {
        return { lado: "derecha", columnas: derecha };
    }
    return undefined;
}
