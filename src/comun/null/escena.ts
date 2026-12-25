import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import type { OverlayHandle, TUI, TuiMouseEvent, TuiMouseEventResult } from "@earendil-works/pi-tui";
import { pintarCon } from "../papeles.ts";
import { ANCHO_PET } from "../pet.ts";
import type { Colita } from "../marco.ts";
import { marcar, transparentar } from "../transparencia.ts";
import type { LugarNull, Zona } from "../zonas.ts";
import { DURACION_APARICION, dibujarAparicion, nitidez } from "./aparicion.ts";
import { sitioDelBocadillo } from "./bocadillo.ts";
import { FOTOGRAMA, FOTOGRAMA_VIAJE, abrirCapa, mover } from "./capa.ts";
import type { Capa } from "./capa.ts";
import { dibujarGlobo } from "./globo.ts";
import type { BotonGlobo, Pie } from "./globo.ts";
import {
    ALTO_MASCOTA,
    dibujarPose,
    duracionDe,
    enCamino,
    flotacion,
    medidaBloque,
    poseEn,
    posicionGlobo,
    ubicar,
} from "./movimiento.ts";
import type { Medida, Pantalla, Pose, Punto } from "./movimiento.ts";
import { marco } from "./piezas.ts";
import type { Pieza } from "./piezas.ts";
import { TAMANO_ENTERO, trazoDe } from "./tamano.ts";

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
    // null habla desde su casa, en miniatura, sin moverse: el globo sale hacia
    // arriba (o abajo) de esta zona, que es él con lo que el globo no debe
    // tapar, como el chat escrito a su lado.
    enCasa?: Zona;
    // Sin zona, dónde se pone: en el centro (por defecto), arriba a la
    // derecha o abajo en el centro.
    lugar?: "centro" | "arriba" | "abajo";
    // El globo resalta: null tiene el teclado.
    destacado?: boolean;
    // null se queda flotando donde está, sin globo ni marco: habla en otro
    // globo que sale de él (bocadillo.ts).
    callado?: boolean;
}

export interface OpcionesEscena {
    tui: TUI;
    tema: () => Theme;
    // Lo que se muestra ahora. Se pide en cada fotograma; sin escenario
    // (por ejemplo, mientras se esperan las zonas) no se dibuja nada.
    escenario: () => Escenario | undefined;
    // Su sitio (junto al chat), si está en pantalla: null sale de él al empezar
    // y vuelve a él al terminar.
    casa?: () => Zona | undefined;
    // null ya está fuera, donde lo dejó otra escena: sale de ahí y no de su
    // casa, a la que vuelve igual al terminar.
    desde?: Pose;
    // null se forma en espiral donde va a hablar, en vez de salir de su casa. Si al
    // terminar no tiene adónde volver, se deshace igual.
    aparicion?: boolean;
    // Si se ve; por defecto, siempre.
    visible?: () => boolean;
    // Dónde está null en cada momento, para que no se vea también en su sitio.
    avisar?: (lugar: LugarNull) => void;
    // Al terminar, se cierre o vuelva a casa.
    alCerrar?: () => void;
    // Un clic en un botón del pie del globo (Pie.acciones). Pi solo manda el
    // puntero en pantalla completa, y lo manda al overlay que está encima
    // aunque no tenga el foco: el menú abierto sigue con el teclado.
    alPulsar?: (accion: string) => void;
}

const iguales = (a: Pose, b: Pose) => a.fila === b.fila && a.col === b.col && a.tamano === b.tamano;

// Si tiene casa, null sale de ella al empezar («saliendo»), explica y vuelve a
// ella al terminar («volviendo»). Si su casa es la miniatura, crece al salir y
// encoge al volver. Entre medias puede hablar desde ella (Escenario.enCasa).
type Fase = "apareciendo" | "saliendo" | "explicando" | "volviendo" | "deshaciendose";

// null en escena: flota sobre la pantalla, viaja junto a lo que explica, lo
// enmarca y habla en un globo. Son overlays sin foco, así que no toma las
// teclas: quien la usa decide cuándo cambia el escenario.
export class Escena {
    private readonly o: OpcionesEscena;
    private readonly trazo = trazoDe(process.env);
    // Desde cuándo flota.
    private comienzo = Date.now();
    private reloj: ReturnType<typeof setInterval> | undefined;
    private ritmo = 0;
    private fase: Fase = "explicando";
    private casa: Zona | undefined;
    private preparada = false;
    // Habla desde su casa, o va hacia ella para hacerlo.
    private enCasa = false;
    // Ya está en ella: la miniatura la dibuja quien la tiene, no la escena.
    private quieta = false;
    private lugar: LugarNull = "en-casa";
    private desde: Pose | undefined;
    private hasta: Pose | undefined;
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

    constructor(opciones: OpcionesEscena) {
        this.o = opciones;
        // Fuera de la silueta de null y de los bordes se ve lo de debajo.
        transparentar(opciones.tui);
        this.mascota = abrirCapa(opciones.tui, true, undefined, this.o.visible);
        this.globo = abrirCapa(opciones.tui, true, (evento) => this.ratonEnGlobo(evento), this.o.visible);
        // El primer fotograma lo pide quien la crea, cuando ya puede dar su
        // escenario.
        this.ponerRitmo(FOTOGRAMA);
    }

    get abierta() {
        return !this.cerrada;
    }

    get apareciendo() {
        return !this.preparada ? this.o.aparicion === true : this.fase === "apareciendo";
    }

    get volviendo() {
        return this.fase === "volviendo" || this.fase === "deshaciendose";
    }

    // Dónde flota null, o adónde está llegando; nada si está en su casa.
    get pose(): Pose | undefined {
        return this.enCasa ? undefined : this.hasta;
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
        this.mascota = abrirCapa(tui, true, undefined, this.o.visible);
        this.globo = abrirCapa(tui, true, (evento) => this.ratonEnGlobo(evento), this.o.visible);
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
        // La primera vez que se dibuja: si null está en su sitio, sale
        // de él.
        if (!this.preparada) {
            this.preparada = true;
            this.casa = this.o.casa?.();
            if (this.o.aparicion) {
                this.fase = "apareciendo";
                this.comienzo = ahora;
            } else if (this.o.desde) {
                this.desde = this.hasta = this.o.desde;
            } else if (this.casa) {
                this.fase = "saliendo";
                this.desde = this.hasta = this.poseCasa(pantalla);
            }
        }
        // Callado sigue donde estaba.
        if (!escenario.callado) {
            this.enCasa = escenario.enCasa !== undefined && this.casa !== undefined;
        }
        if (this.volviendo || this.fase === "apareciendo") {
            this.enCasa = false;
        } else if (this.quieta && !this.enCasa) {
            this.fase = "saliendo";
        }

        const tema = this.o.tema();
        const lado = escenario.alLado ? ladoLibre(escenario.alLado, pantalla) : undefined;
        let botones: BotonGlobo[] = [];
        const dibujar = (anchoTexto?: number, colita?: Colita) =>
            dibujarGlobo(
                escenario.texto,
                escenario.pie,
                colita ? pantalla.columnas : (lado?.columnas ?? pantalla.columnas) - ANCHO_PET - 1,
                (color, texto) => tema.fg(color, texto),
                anchoTexto,
                {
                    ...(escenario.destacado && { destacado: true }),
                    ...(colita && { colita }),
                    botones: (botones = []),
                },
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
        let puntoGlobo: Punto | undefined;
        if (this.enCasa && escenario.enCasa) {
            ({ lineas: lineasGlobo, punto: puntoGlobo } = globoEnCasa(escenario.enCasa, pantalla, dibujar));
        }
        const destino: Pose =
            this.fase === "volviendo" || this.enCasa
                ? this.poseCasa(pantalla)
                : (escenario.callado || this.fase === "deshaciendose") && this.hasta
                  ? dentroDe(this.hasta, pantalla)
                  : { ...ubicarEscenario(escenario, bloque, pantalla), tamano: TAMANO_ENTERO };
        if (!this.hasta || !this.desde || this.fase === "apareciendo") {
            this.desde = this.hasta = destino;
        } else if (this.quieta && this.enCasa) {
            // Su sitio se movió con el chat: ya está en él, no viaja.
            this.desde = this.hasta = destino;
        } else if (!iguales(destino, this.hasta)) {
            this.desde = enCamino(this.desde, this.hasta, ahora - this.inicioViaje);
            this.hasta = destino;
            this.inicioViaje = ahora;
        }
        if (this.fase === "apareciendo" || this.fase === "deshaciendose") {
            const pasado = ahora - this.comienzo;
            if (pasado < DURACION_APARICION) {
                this.dibujarEspiral(this.hasta, this.fase === "apareciendo" ? pasado : DURACION_APARICION - pasado, pantalla);
                return;
            }
            if (this.fase === "deshaciendose") {
                this.cerrar();
                return;
            }
            this.fase = "explicando";
            this.comienzo = ahora;
        }
        const viajando = ahora - this.inicioViaje < duracionDe(this.desde, this.hasta);
        const pose = enCamino(this.desde, this.hasta, ahora - this.inicioViaje);
        this.ponerRitmo(viajando ? FOTOGRAMA_VIAJE : FOTOGRAMA);

        if (!viajando && this.fase === "volviendo") {
            // Ya está en su sitio, donde se vuelve a dibujar.
            this.cerrar();
            return;
        }
        if (!viajando && this.fase === "saliendo") {
            this.fase = "explicando";
            this.comienzo = ahora;
        }
        this.quieta = this.enCasa && !viajando;
        this.decir(
            this.quieta
                ? "en-casa"
                : this.enCasa || this.fase === "volviendo"
                  ? "volviendo"
                  : this.fase === "saliendo"
                    ? "saliendo"
                    : "fuera",
        );

        // Solo flota cuando ya está fuera: sale y vuelve a su sitio en reposo.
        const subida = this.fase === "explicando" && !this.enCasa ? flotacion(ahora - this.comienzo) : 0;
        const { punto, lineas } = dibujarPose(pose, subida, this.trazo);
        mover(
            this.mascota,
            punto,
            lineas.map((l) => pintarCon(this.o.tui, tema, "logo", l)),
        );
        mover(this.globo, puntoGlobo ?? posicionGlobo(this.hasta), lineasGlobo);
        marcar(this.mascota.lineas);
        marcar(lineasGlobo);
        this.botones = botones;
        // El globo y el marco, solo mientras null explica algo.
        const explicando = this.fase === "explicando" && !viajando && !escenario.callado;
        this.ponerPiezas(
            escenario.zona && this.fase === "explicando" && !escenario.sinMarco && !escenario.callado
                ? marco(escenario.zona, pantalla.filas, pantalla.columnas)
                : [],
        );

        const clave = JSON.stringify([
            this.mascota.opciones,
            this.mascota.lineas,
            this.globo.opciones,
            lineasGlobo,
            explicando,
            this.quieta,
        ]);
        this.globoVisible = explicando;
        if (clave !== this.dibujado) {
            this.dibujado = clave;
            this.mascota.handle.setHidden(this.quieta);
            this.globo.handle.setHidden(!explicando);
            tui.requestRender();
        }
    }

    // null a medio formar, aún sin globo ni marco.
    private dibujarEspiral(pose: Pose, ms: number, pantalla: Pantalla) {
        const tema = this.o.tema();
        const claro = nitidez(ms);
        const { punto, lineas } = dibujarAparicion(pose, ms, this.trazo, pantalla);
        mover(
            this.mascota,
            punto,
            lineas.map((l) =>
                claro < 0.8 ? tema.fg(claro < 0.5 ? "dim" : "muted", l) : pintarCon(this.o.tui, tema, "logo", l),
            ),
        );
        marcar(this.mascota.lineas);
        this.ponerRitmo(FOTOGRAMA_VIAJE);
        this.ponerPiezas([]);
        this.decir("fuera");
        this.globoVisible = false;
        this.globo.handle.setHidden(true);
        this.mascota.handle.setHidden(false);
        this.dibujado = "";
        this.o.tui.requestRender();
    }

    // Termina: si null salió de su sitio, antes vuelve a él.
    volver() {
        if (this.cerrada || this.volviendo) {
            return;
        }
        // Si su sitio ya no se ve (la terminal encogió), no hay adónde volver.
        // Y si ya está en él, tampoco.
        if (this.quieta || !this.casa || (this.o.casa && !this.o.casa())) {
            if (this.o.aparicion && this.hasta && !this.quieta) {
                this.fase = "deshaciendose";
                this.comienzo = Date.now();
                this.actualizar();
            } else {
                this.cerrar();
            }
            return;
        }
        this.fase = "volviendo";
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
        this.decir("en-casa");
        this.o.alCerrar?.();
    }

    // Avisa de dónde está null, si cambió.
    private decir(lugar: LugarNull) {
        if (lugar !== this.lugar) {
            this.lugar = lugar;
            this.o.avisar?.(lugar);
        }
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
            const capa = abrirCapa(this.o.tui, false, undefined, this.o.visible);
            const lineas = pieza.lineas.map((l) => tema.fg("borderAccent", l));
            // Las líneas del marco van sobre el fondo de lo que enmarcan.
            marcar(lineas);
            mover(capa, pieza, lineas);
            return capa.handle;
        });
    }

    // Cada cuánto se dibuja: más a menudo mientras viaja.
    private ponerRitmo(ms: number) {
        if (ms === this.ritmo) {
            return;
        }
        this.ritmo = ms;
        clearInterval(this.reloj);
        this.reloj = setInterval(() => this.actualizar(), ms);
        this.reloj.unref();
    }

    private poseCasa(pantalla: Pantalla) {
        return poseEn(this.o.casa?.() ?? this.casa!, pantalla);
    }
}

function limitar(valor: number, maximo: number) {
    return Math.max(0, Math.min(valor, maximo));
}

// El globo que sale de null en su casa. Dónde va la colita depende de lo que
// mida. Si no cabe, se ensancha para ocupar menos filas.
function globoEnCasa(
    zona: Zona,
    pantalla: Pantalla,
    dibujar: (anchoTexto: number | undefined, colita: Colita) => string[],
): { lineas: string[]; punto: Punto } {
    const con = (anchoTexto?: number) => {
        const ancho = Math.max(0, ...dibujar(anchoTexto, { lado: "abajo", col: 1 }).map(visibleWidth));
        const sitio = sitioDelBocadillo(zona, pantalla, ancho);
        return { sitio, lineas: dibujar(anchoTexto, sitio.colita) };
    };
    let { sitio, lineas } = con();
    if (lineas.length > sitio.altoMaximo) {
        ({ sitio, lineas } = con(pantalla.columnas));
    }
    const fila = sitio.colita.lado === "abajo" ? zona.fila - lineas.length : zona.fila + zona.alto;
    return { lineas, punto: { fila: Math.max(0, fila), col: sitio.col } };
}

// La misma pose, o lo más cerca que quepa si la terminal encogió.
function dentroDe(pose: Pose, pantalla: Pantalla): Pose {
    return {
        fila: limitar(pose.fila, pantalla.filas - ALTO_MASCOTA),
        col: limitar(pose.col, pantalla.columnas - ANCHO_PET),
        tamano: TAMANO_ENTERO,
    };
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
