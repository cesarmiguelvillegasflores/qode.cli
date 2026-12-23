import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { Component, OverlayHandle, OverlayOptions, TUI } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { ANCHO_PET } from "../../comun/pet.ts";
import { filasDesplazadas } from "../../comun/tui.ts";
import { EVENTO_TARJETA, EVENTO_ZONAS } from "../../comun/zonas.ts";
import type { AvisoTarjeta, AvisoZonas, EstadoTarjeta, Zona } from "../../comun/zonas.ts";
import { dibujarGlobo } from "./globo.ts";
import { marco } from "./marco.ts";
import type { Pieza } from "./marco.ts";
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
import { PASOS, otroPaso } from "./pasos.ts";
import type { Paso } from "./pasos.ts";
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

// Con el dibujo del inicio en pantalla, la mascota sale de él al empezar
// («saliendo»), recorre la pantalla mientras «qode» queda solo y centrado, y
// vuelve a él al terminar («volviendo»).
type Fase = "saliendo" | "recorriendo" | "volviendo";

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
        // Las zonas de la cabecera suben con ella cuando lo que hay debajo no
        // cabe, por ejemplo con los avisos de Pi al arrancar.
        let desplazadas = 0;
        const situarZona = (id: string): Zona | undefined => {
            for (const [origen, zonas] of zonasPorOrigen) {
                if (origen === "inicio" && conConversacion && id !== "editor") {
                    continue;
                }
                const zona = zonas.find((z) => z.id === id);
                if (zona) {
                    return origen === "inicio" && id !== "editor"
                        ? { ...zona, fila: zona.fila - desplazadas }
                        : zona;
                }
            }
            return undefined;
        };
        // Solo si se ve entera: la primera fila la tapa la barra.
        const buscarZona = (id: string) => {
            const zona = situarZona(id);
            return zona && (zona.fila > 0 || zonaEnBarra(id)) ? zona : undefined;
        };
        const zonaEnBarra = (id: string) =>
            zonasPorOrigen.get("barra")?.some((z) => z.id === id) ?? false;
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
                desplazadas = filasDesplazadas(tui);
                let indice = otroPaso(PASOS, -1, 1, hayZona) ?? 0;
                let fase: Fase = "recorriendo";
                // Si la mascota salió de la tarjeta del inicio, adonde vuelve.
                let casa: Zona | undefined;
                let preparado = false;
                let desde: Punto | undefined;
                let hasta: Punto | undefined;
                let inicioViaje = 0;
                let dibujado = "";
                let clavePiezas = "";
                let piezas: OverlayHandle[] = [];
                let cerrado = false;

                const mascota = abrirCapa(tui, true);
                const globo = abrirCapa(tui, true);

                const avisarTarjeta = (estado: EstadoTarjeta) =>
                    pi.events.emit(EVENTO_TARJETA, { estado } satisfies AvisoTarjeta);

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

                // La mascota justo sobre su dibujo en la tarjeta del inicio.
                function puntoCasa(pantalla: Pantalla) {
                    const zona = situarZona("mascota") ?? casa!;
                    return ubicar(zona, true, { ancho: ANCHO_PET, alto: ALTO_MASCOTA }, pantalla);
                }

                function ubicarPaso(paso: Paso, zona: Zona | undefined, bloque: Medida, pantalla: Pantalla) {
                    const junto = ubicar(zona, false, bloque, pantalla);
                    const ancla = paso.debajoDe ? buscarZona(paso.debajoDe) : undefined;
                    if (!ancla || !zona) {
                        return junto;
                    }
                    // Debajo del ancla, pero centrado con su propia zona.
                    const debajo = ubicar(ancla, false, bloque, pantalla, true);
                    return { fila: debajo.fila, col: junto.col };
                }

                function actualizar(ahora = Date.now()) {
                    if (cerrado) {
                        return;
                    }
                    desplazadas = filasDesplazadas(tui);
                    const pantalla = { filas: tui.terminal.rows, columnas: tui.terminal.columns };
                    const paso = PASOS[indice]!;
                    const zona = paso.zona ? buscarZona(paso.zona) : undefined;
                    const esperando = !conConversacion && !zonasPorOrigen.has("inicio");
                    if (paso.zona && !zona && esperando && ahora - comienzo < ESPERA_ZONAS) {
                        return;
                    }
                    // La primera vez que se dibuja: si está la mascota del
                    // inicio, la de la guía aparece sobre ella y el inicio deja
                    // su hueco.
                    if (!preparado) {
                        preparado = true;
                        casa = buscarZona("mascota");
                        if (casa) {
                            fase = "saliendo";
                            desde = hasta = puntoCasa(pantalla);
                            inicioViaje = ahora - DURACION_VIAJE;
                            avisarTarjeta("sin-mascota");
                        }
                    }

                    const visibles = PASOS.filter(
                        (otro) => otro.zona === undefined || otro.siempre || hayZona(otro.zona),
                    );
                    const dibujar = (anchoTexto?: number) =>
                        dibujarGlobo(
                            textos().pasos[paso.texto],
                            visibles.indexOf(paso) + 1,
                            visibles.length,
                            pantalla.columnas - ANCHO_PET - 1,
                            (color, texto) => tema().fg(color, texto),
                            anchoTexto,
                        );
                    const medir = (lineas: string[]) =>
                        medidaBloque({
                            ancho: Math.max(0, ...lineas.map(visibleWidth)),
                            alto: lineas.length,
                        });
                    let lineasGlobo = dibujar();
                    let bloque = medir(lineasGlobo);
                    // Si no cabe debajo de su ancla, el globo se ensancha para
                    // ocupar menos filas.
                    const ancla = paso.debajoDe ? buscarZona(paso.debajoDe) : undefined;
                    if (ancla && bloque.alto > pantalla.filas - ancla.fila - ancla.alto) {
                        lineasGlobo = dibujar(pantalla.columnas);
                        bloque = medir(lineasGlobo);
                    }
                    const destino =
                        fase === "volviendo"
                            ? puntoCasa(pantalla)
                            : ubicarPaso(paso, zona, bloque, pantalla);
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

                    if (!viajando && fase === "volviendo") {
                        // Ya está sobre su dibujo: el inicio vuelve a pintarlo.
                        cerrar();
                        return;
                    }
                    if (!viajando && fase === "saliendo") {
                        fase = "recorriendo";
                        avisarTarjeta("solo-logo");
                    }

                    // Al volver se posa en reposo, como está en el dibujo.
                    const subida = fase === "volviendo" ? 0 : flotacion(ahora - comienzo);
                    mover(
                        mascota,
                        posicion,
                        lineasMascota(subida).map((l) => tema().fg("accent", l)),
                    );
                    mover(globo, posicionGlobo(hasta), lineasGlobo);
                    // El globo y el marco, solo mientras la mascota explica algo.
                    const explicando = fase === "recorriendo" && !viajando;
                    ponerPiezas(
                        zona && fase === "recorriendo" && !paso.sinMarco
                            ? marco(zona, pantalla.filas, pantalla.columnas)
                            : [],
                    );

                    const clave = JSON.stringify([mascota.opciones, mascota.lineas, globo.opciones, lineasGlobo, explicando]);
                    if (clave !== dibujado) {
                        dibujado = clave;
                        mascota.handle.setHidden(false);
                        globo.handle.setHidden(!explicando);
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
                    if (casa) {
                        avisarTarjeta("completa");
                    }
                    terminar(true);
                }

                // Termina el recorrido: si la mascota salió del inicio, antes
                // vuelve a su dibujo, con «qode» otra vez en su sitio.
                function volver() {
                    if (!casa) {
                        cerrar();
                        return;
                    }
                    if (fase === "volviendo") {
                        return;
                    }
                    fase = "volviendo";
                    avisarTarjeta("sin-mascota");
                    actualizar();
                }

                function avanzar(direccion: 1 | -1) {
                    const otro = otroPaso(PASOS, indice, direccion, hayZona);
                    if (otro === undefined) {
                        if (direccion === 1) {
                            volver();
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
                        if (fase === "volviendo") {
                            return;
                        }
                        if (matchesKey(datos, Key.escape)) {
                            volver();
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
