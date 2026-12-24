import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { Escena } from "../../comun/null/escena.ts";
import type { Escenario } from "../../comun/null/escena.ts";
import { HUECO } from "../../comun/null/globo.ts";
import { filasDesplazadas } from "../../comun/tui.ts";
import { EVENTO_TARJETA, EVENTO_ZONAS } from "../../comun/zonas.ts";
import type { AvisoTarjeta, AvisoZonas, Zona } from "../../comun/zonas.ts";
import { PASOS, otroPaso } from "./pasos.ts";
import { textos } from "./textos.ts";

const FILAS_MINIMAS = 20;
const COLUMNAS_MINIMAS = 60;
// Al arrancar, lo que espera la mascota a que el inicio diga dónde está su
// dibujo antes de aparecer en el centro.
const ESPERA_ZONAS = 300;

// Por ahora el recorrido se muestra cada vez que arranca qode. Para mostrarlo
// solo la primera vez, este es el único sitio que hay que cambiar.
function debeMostrarse() {
    return true;
}

// La guía: la mascota recorre la pantalla flotando, enmarca cada elemento y
// lo explica en un globo (src/comun/null/escena.ts). Sabe dónde está cada
// cosa por las zonas que publican la barra y el inicio (src/comun/zonas.ts).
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
        // Con mensajes, la guía no explica la tarjeta del inicio, salvo el
        // editor, que Pi mantiene abajo, y la mascota: mientras se vea, null
        // sale de ella en vez de quedarse dibujado.
        const conConversacion = ctx.sessionManager
            .getEntries()
            .some(({ type }) => type === "message");
        // Las zonas de la cabecera suben con ella cuando lo que hay debajo no
        // cabe, por ejemplo con los avisos de Pi al arrancar.
        let desplazadas = 0;
        const situarZona = (id: string): Zona | undefined => {
            for (const [origen, zonas] of zonasPorOrigen) {
                if (origen === "inicio" && conConversacion && id !== "editor" && id !== "mascota") {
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
                const comienzo = Date.now();
                desplazadas = filasDesplazadas(tui);
                let indice = otroPaso(PASOS, -1, 1, hayZona) ?? 0;

                // Lo que dice la mascota en el paso actual, o nada mientras
                // espera a que el inicio diga dónde está cada cosa.
                function escenario(): Escenario | undefined {
                    desplazadas = filasDesplazadas(tui);
                    const paso = PASOS[indice]!;
                    const zona = paso.zona ? buscarZona(paso.zona) : undefined;
                    const esperando = !zonasPorOrigen.has("inicio");
                    if (paso.zona && !zona && esperando && Date.now() - comienzo < ESPERA_ZONAS) {
                        return undefined;
                    }
                    const visibles = PASOS.filter(
                        (otro) => otro.zona === undefined || otro.siempre || hayZona(otro.zona),
                    );
                    const numero = visibles.indexOf(paso) + 1;
                    const t = textos();
                    const debajoDe = paso.debajoDe ? buscarZona(paso.debajoDe) : undefined;
                    return {
                        texto: t.pasos[paso.texto],
                        pie: {
                            ayuda: numero === visibles.length ? t.ayudaFinal : t.ayuda,
                            cuenta: `${numero}/${visibles.length}`,
                            // Igual en todos los pasos, para que el globo no cambie.
                            ancho:
                                Math.max(visibleWidth(t.ayuda), visibleWidth(t.ayudaFinal)) +
                                HUECO +
                                visibleWidth(`${visibles.length}/${visibles.length}`),
                        },
                        ...(zona && { zona }),
                        ...(paso.sinMarco && { sinMarco: true }),
                        ...(debajoDe && { debajoDe }),
                    };
                }

                const escena = new Escena({
                    tui,
                    tema: () => ctx.ui.theme,
                    escenario,
                    casa: () => buscarZona("mascota"),
                    avisarTarjeta: (estado) =>
                        pi.events.emit(EVENTO_TARJETA, { estado } satisfies AvisoTarjeta),
                    alCerrar: () => {
                        alCambiarZonas = () => {};
                        cerrarActual = undefined;
                        terminar(true);
                    },
                });

                function avanzar(direccion: 1 | -1) {
                    const otro = otroPaso(PASOS, indice, direccion, hayZona);
                    if (otro === undefined) {
                        if (direccion === 1) {
                            escena.volver();
                        }
                        return;
                    }
                    indice = otro;
                    escena.actualizar();
                }

                alCambiarZonas = () => escena.actualizar();
                cerrarActual = () => escena.cerrar();
                escena.actualizar();

                // El overlay que recibe las teclas no dibuja nada.
                return {
                    render: () => [],
                    invalidate: () => escena.invalidar(),
                    handleInput(datos: string) {
                        if (escena.volviendo) {
                            return;
                        }
                        if (matchesKey(datos, Key.escape)) {
                            escena.volver();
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
