import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { guardarAjuste, leerAjuste, rutaDeAjustes } from "../../shared/settings.ts";
import { EVENTO_IDIOMA } from "../../shared/language.ts";
import { modeloReal } from "../../shared/model.ts";
import { Escena } from "../../shared/null/scene.ts";
import type { Escenario } from "../../shared/null/scene.ts";
import { HUECO } from "../../shared/null/balloon.ts";
import { filasDesplazadas } from "../../shared/tui.ts";
import { EVENTO_CHAT, EVENTO_NULL, EVENTO_ZONAS } from "../../shared/zones.ts";
import type { AvisoChat, AvisoNull, AvisoZonas, Zona } from "../../shared/zones.ts";
import { PASOS, otroPaso, seMuestra } from "./steps.ts";
import type { Situacion } from "./steps.ts";
import { textos } from "./texts.ts";

const FILAS_MINIMAS = 20;
const COLUMNAS_MINIMAS = 60;
// El ajuste de qode.json que recuerda que la bienvenida ya se vio. Conserva el
// nombre que tenía, para no repetírsela a quien ya la vio.
const VISTO = "tourSeen";

// La bienvenida empieza sola únicamente la primera vez que se usa qode.
function debeMostrarse() {
    return leerAjuste(rutaDeAjustes(), VISTO) !== true;
}

function recordarVisto() {
    try {
        guardarAjuste(rutaDeAjustes(), VISTO, true);
    } catch {
        // Sin poder guardarlo, se verá otra vez al abrir qode.
    }
}

// La bienvenida: null recorre la pantalla flotando, enmarca cada elemento y lo
// explica en un globo (src/comun/null/escena.ts). Sabe dónde está cada
// cosa por las zonas que publican la barra, el inicio y el chat
// (src/comun/zonas.ts).
export function bienvenida(pi: ExtensionAPI) {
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
        // Con mensajes, null no explica la tarjeta del inicio.
        const conConversacion = ctx.sessionManager
            .getEntries()
            .some(({ type }) => type === "message");
        // Las zonas de la cabecera suben con ella cuando lo que hay debajo no
        // cabe, por ejemplo con los avisos de Pi al arrancar.
        let desplazadas = 0;
        const situarZona = (id: string): Zona | undefined => {
            for (const [origen, zonas] of zonasPorOrigen) {
                if (origen === "inicio" && conConversacion) {
                    continue;
                }
                const zona = zonas.find((z) => z.id === id);
                if (zona) {
                    return origen === "inicio" ? { ...zona, fila: zona.fila - desplazadas } : zona;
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
        // Cambia sobre la marcha: el uso del plan llega cuando responde el
        // proveedor.
        const situacion = (): Situacion => ({
            hayZona: (id) => buscarZona(id) !== undefined,
            hayModelo: modeloReal(ctx) !== undefined,
        });

        // Termina con false si la terminal es demasiado pequeña para mostrarlo.
        return ctx.ui.custom<boolean>(
            (tui, _theme, _teclas, terminar) => {
                if (tui.terminal.rows < FILAS_MINIMAS || tui.terminal.columns < COLUMNAS_MINIMAS) {
                    queueMicrotask(() => terminar(false));
                    return { render: () => [], invalidate() {} };
                }
                desplazadas = filasDesplazadas(tui);
                let indice = otroPaso(PASOS, -1, 1, situacion()) ?? 0;

                // Lo que dice null en el paso actual.
                function escenario(): Escenario {
                    desplazadas = filasDesplazadas(tui);
                    const ahora = situacion();
                    // Lo que explicaba ya no está en pantalla, o apareció lo que
                    // decía que faltaba: sigue con lo más cercano.
                    if (!seMuestra(PASOS[indice]!, ahora)) {
                        indice = otroPaso(PASOS, indice, 1, ahora) ?? indice;
                    }
                    const paso = PASOS[indice]!;
                    const zona = buscarZona(paso.zona);
                    const visibles = PASOS.filter((otro) => seMuestra(otro, ahora));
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
                    casa: () => buscarZona("null"),
                    avisar: (lugar) =>
                        pi.events.emit(EVENTO_NULL, { lugar } satisfies AvisoNull),
                    alCerrar: () => {
                        alCambiarZonas = () => {};
                        cerrarActual = undefined;
                        terminar(true);
                    },
                });

                function acabar() {
                    recordarVisto();
                    escena.volver();
                }

                function avanzar(direccion: 1 | -1) {
                    const otro = otroPaso(PASOS, indice, direccion, situacion());
                    if (otro === undefined) {
                        if (direccion === 1) {
                            acabar();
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
                            acabar();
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

    // La primera vez, cuando null llega junto al chat. Si el usuario no entró
    // con Enter, ya está haciendo otra cosa: queda para la próxima.
    let contexto: ExtensionContext | undefined;
    pi.on("session_start", (_e, ctx) => {
        contexto = ctx;
    });
    pi.events.on(EVENTO_CHAT, (datos) => {
        const { estado, conEnter } = datos as AvisoChat;
        if (contexto && estado === "abierto" && conEnter && debeMostrarse()) {
            void recorrer(contexto);
        }
    });

    pi.on("session_shutdown", () => {
        contexto = undefined;
        cerrarActual?.();
    });

    function registrar() {
        pi.registerCommand("welcome", {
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
