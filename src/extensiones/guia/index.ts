import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, OverlayHandle, OverlayOptions, TUI } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { ANCHO_PET } from "../../comun/pet.ts";
import { EVENTO_ZONAS } from "../../comun/zonas.ts";
import type { AvisoZonas, Zona } from "../../comun/zonas.ts";
import { dibujarGlobo } from "./globo.ts";
import { marco } from "./marco.ts";
import type { Pieza } from "./marco.ts";
import {
    DURACION_VIAJE,
    flotacion,
    interpolar,
    lineasMascota,
    medidaBloque,
    posicionGlobo,
    ubicar,
} from "./movimiento.ts";
import type { Punto } from "./movimiento.ts";
import { PASOS, otroPaso } from "./pasos.ts";
import { textos } from "./textos.ts";

const FILAS_MINIMAS = 20;
const COLUMNAS_MINIMAS = 60;
// Unos 20 fotogramas por segundo, solo mientras dura el recorrido.
const FOTOGRAMA = 50;
// Al arrancar, lo que espera la mascota a que el inicio diga dónde está su
// dibujo antes de aparecer en el centro.
const ESPERA_ZONAS = 300;

// Por ahora el recorrido se muestra cada vez que arranca qode. Para mostrarlo
// solo la primera vez, este es el único sitio que hay que cambiar.
function debeMostrarse() {
    return true;
}

// Un overlay sin foco cuyas líneas y posición cambian en cada fotograma: Pi
// guarda las opciones por referencia, así que basta con cambiarlas.
interface Capa {
    opciones: OverlayOptions;
    handle: OverlayHandle;
    lineas: string[];
}

function abrirCapa(tui: TUI, oculta = false): Capa {
    const opciones: OverlayOptions = { row: 0, col: 0, width: 1, nonCapturing: true };
    const capa = { opciones, lineas: [] as string[] } as Capa;
    const componente: Component = {
        render: () => capa.lineas,
        invalidate() {},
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

// La guía: la mascota recorre la pantalla flotando, enmarca cada elemento y
// lo explica en un globo. Sabe dónde está cada cosa por las zonas que publican
// la barra y el inicio (src/comun/zonas.ts).
export function guia(pi: ExtensionAPI) {
    const zonasPorOrigen = new Map<string, Zona[]>();
    let alCambiarZonas = () => {};
    let cerrarActual: (() => void) | undefined;

    pi.events.on(EVENTO_ZONAS, (datos) => {
        const { origen, zonas } = datos as AvisoZonas;
        zonasPorOrigen.set(origen, zonas);
        alCambiarZonas();
    });

    function recorrer(ctx: ExtensionContext) {
        cerrarActual?.();
        // Con mensajes, la cabecera del inicio ya se desplazó: sus zonas
        // no valen, salvo el editor, que Pi mantiene abajo.
        const conConversacion = ctx.sessionManager
            .getEntries()
            .some(({ type }) => type === "message");
        const buscarZona = (id: string) => {
            for (const [origen, zonas] of zonasPorOrigen) {
                if (origen === "inicio" && conConversacion && id !== "editor") {
                    continue;
                }
                const zona = zonas.find((z) => z.id === id);
                if (zona) {
                    return zona;
                }
            }
            return undefined;
        };
        const hayZona = (id: string) => buscarZona(id) !== undefined;

        // Termina con false si la terminal es demasiado pequeña para mostrarlo.
        return ctx.ui.custom<boolean>(
            (tui, _theme, _teclas, terminar) => {
                if (tui.terminal.rows < FILAS_MINIMAS || tui.terminal.columns < COLUMNAS_MINIMAS) {
                    queueMicrotask(() => terminar(false));
                    return { render: () => [], invalidate() {} };
                }
                const tema = () => ctx.ui.theme;
                const comienzo = Date.now();
                let indice = otroPaso(PASOS, -1, 1, hayZona) ?? 0;
                let desde: Punto | undefined;
                let hasta: Punto | undefined;
                let inicioViaje = 0;
                let dibujado = "";
                let clavePiezas = "";
                let piezas: OverlayHandle[] = [];
                let cerrado = false;

                const mascota = abrirCapa(tui, true);
                const globo = abrirCapa(tui, true);

                function ponerPiezas(nuevas: Pieza[]) {
                    const clave = JSON.stringify(nuevas);
                    if (clave === clavePiezas) {
                        return;
                    }
                    clavePiezas = clave;
                    for (const handle of piezas) {
                        handle.hide();
                    }
                    piezas = nuevas.map((pieza) => {
                        const capa = abrirCapa(tui);
                        mover(
                            capa,
                            pieza,
                            pieza.lineas.map((l) => tema().fg("borderAccent", l)),
                        );
                        return capa.handle;
                    });
                }

                function actualizar(ahora = Date.now()) {
                    if (cerrado) {
                        return;
                    }
                    const pantalla = { filas: tui.terminal.rows, columnas: tui.terminal.columns };
                    const paso = PASOS[indice]!;
                    const zona = paso.zona ? buscarZona(paso.zona) : undefined;
                    const esperando = !conConversacion && !zonasPorOrigen.has("inicio");
                    if (paso.zona && !zona && esperando && ahora - comienzo < ESPERA_ZONAS) {
                        return;
                    }

                    const visibles = PASOS.filter(
                        (otro) => otro.zona === undefined || otro.posar || hayZona(otro.zona),
                    );
                    const lineasGlobo = dibujarGlobo(
                        textos().pasos[paso.texto],
                        visibles.indexOf(paso) + 1,
                        visibles.length,
                        pantalla.columnas - ANCHO_PET - 1,
                        (color, texto) => tema().fg(color, texto),
                    );
                    const bloque = medidaBloque({
                        ancho: Math.max(0, ...lineasGlobo.map(visibleWidth)),
                        alto: lineasGlobo.length,
                    });
                    const destino = ubicar(zona, paso.posar === true, bloque, pantalla);
                    if (!hasta || !desde) {
                        desde = hasta = destino;
                        inicioViaje = ahora - DURACION_VIAJE;
                    } else if (!iguales(destino, hasta)) {
                        desde = interpolar(desde, hasta, (ahora - inicioViaje) / DURACION_VIAJE);
                        hasta = destino;
                        inicioViaje = ahora;
                    }
                    const viajando = ahora - inicioViaje < DURACION_VIAJE;
                    const posicion = interpolar(desde, hasta, (ahora - inicioViaje) / DURACION_VIAJE);

                    mover(
                        mascota,
                        posicion,
                        lineasMascota(flotacion(ahora - comienzo)).map((l) => tema().fg("accent", l)),
                    );
                    mover(globo, posicionGlobo(hasta), lineasGlobo);
                    ponerPiezas(zona && !paso.posar ? marco(zona, pantalla.filas, pantalla.columnas) : []);

                    const clave = JSON.stringify([mascota.opciones, mascota.lineas, globo.opciones, lineasGlobo, viajando]);
                    if (clave !== dibujado) {
                        dibujado = clave;
                        mascota.handle.setHidden(false);
                        // El globo aparece cuando la mascota llega.
                        globo.handle.setHidden(viajando);
                        tui.requestRender();
                    }
                }

                function cerrar() {
                    if (cerrado) {
                        return;
                    }
                    cerrado = true;
                    clearInterval(reloj);
                    alCambiarZonas = () => {};
                    cerrarActual = undefined;
                    for (const handle of [mascota.handle, globo.handle, ...piezas]) {
                        handle.hide();
                    }
                    terminar(true);
                }

                function avanzar(direccion: 1 | -1) {
                    const otro = otroPaso(PASOS, indice, direccion, hayZona);
                    if (otro === undefined) {
                        if (direccion === 1) {
                            cerrar();
                        }
                        return;
                    }
                    indice = otro;
                    actualizar();
                }

                const reloj = setInterval(() => actualizar(), FOTOGRAMA);
                reloj.unref();
                alCambiarZonas = () => actualizar();
                cerrarActual = cerrar;
                actualizar();

                // El overlay que recibe las teclas no dibuja nada.
                return {
                    render: () => [],
                    invalidate: () => {
                        dibujado = "";
                        clavePiezas = "";
                    },
                    handleInput(datos: string) {
                        if (matchesKey(datos, Key.escape)) {
                            cerrar();
                        } else if (
                            matchesKey(datos, Key.enter) ||
                            matchesKey(datos, Key.right) ||
                            matchesKey(datos, Key.space)
                        ) {
                            avanzar(1);
                        } else if (matchesKey(datos, Key.left) || matchesKey(datos, Key.backspace)) {
                            avanzar(-1);
                        }
                    },
                };
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: 1 },
            },
        );
    }

    pi.on("session_start", (evento, ctx) => {
        if (ctx.mode === "tui" && evento.reason === "startup" && debeMostrarse()) {
            void recorrer(ctx);
        }
    });

    pi.on("session_shutdown", () => cerrarActual?.());

    function registrar() {
        pi.registerCommand("tour", {
            description: textos().descripcion,
            handler: async (_argumentos, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(textos().soloInteractivo, "error");
                    return;
                }
                if (!(await recorrer(ctx))) {
                    ctx.ui.notify(
                        textos().pequena(`${COLUMNAS_MINIMAS}×${FILAS_MINIMAS}`),
                        "warning",
                    );
                }
            },
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
