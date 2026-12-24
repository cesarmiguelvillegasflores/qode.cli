import type {
    ExtensionAPI,
    ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { costoDeSesion } from "./costo.ts";
import { modeloReal } from "./sesion.ts";
import { esGratis, usoDeCabeceras, usoDeOpenRouter } from "./uso.ts";
import type { Uso } from "./uso.ts";
import { ultimoCambio } from "./git.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { leerRama } from "../../comun/git.ts";
import { idiomaActual } from "../../comun/idioma.ts";
import { EVENTO_ZONAS, claveDeZonas } from "../../comun/zonas.ts";
import type { AvisoZonas } from "../../comun/zonas.ts";
import { dibujarLinea, zonasDeLinea } from "./linea.ts";
import type { Datos } from "./linea.ts";

const OPENROUTER = "https://openrouter.ai/api/v1";

// Pi no tiene una zona fija arriba: la línea es un overlay sin foco anclado a
// la primera fila, que tapa la fila de la conversación que haya debajo.
export function barra(pi: ExtensionAPI) {
    let datos: Datos = { carpeta: "" };
    // Pi pide el overlay en cada fotograma: se guarda hasta que algo cambie.
    let lineas: string[] | undefined;
    let anchoDibujado = 0;
    let idiomaDibujado = idiomaActual();
    let zonasAvisadas = "";
    let redibujar = () => {};
    let activa = false;
    let leyendo = false;
    let repetir = false;
    let uso: Uso | undefined;
    let consultando = false;

    function cambiar() {
        lineas = undefined;
        redibujar();
    }

    // Dice a la guía dónde quedó cada segmento, solo cuando cambia.
    function avisarZonas(ancho: number) {
        const zonas = zonasDeLinea(datos, ancho);
        const clave = claveDeZonas(zonas);
        if (clave !== zonasAvisadas) {
            zonasAvisadas = clave;
            pi.events.emit(EVENTO_ZONAS, { origen: "barra", zonas } satisfies AvisoZonas);
        }
    }

    function leerModelo(ctx: ExtensionContext) {
        const model = modeloReal(ctx);
        datos.modelo = model?.id;
        datos.nivel = model?.reasoning ? pi.getThinkingLevel() : undefined;
        cambiar();
    }

    // Contexto, costo y uso del plan, a la derecha. Sin modelo no hay nada que
    // medir. El costo recorre toda la sesión: se calcula en los eventos, no al
    // dibujar.
    function leerConsumo(ctx: ExtensionContext) {
        datos.consumo = modeloReal(ctx)
            ? {
                  contexto: ctx.getContextUsage()?.percent ?? null,
                  costo: costoDeSesion(ctx.sessionManager.getEntries()),
                  uso,
              }
            : undefined;
        cambiar();
    }

    function ponerUso(nuevo: Uso | undefined) {
        uso = nuevo;
        if (datos.consumo) {
            datos.consumo.uso = nuevo;
        }
        cambiar();
    }

    // OpenRouter no manda el uso en las respuestas: se consulta su key al
    // empezar, al cambiar de modelo y al terminar cada turno.
    async function consultarOpenRouter(ctx: ExtensionContext) {
        const modelo = modeloReal(ctx);
        if (modelo?.provider !== "openrouter" || consultando) {
            return;
        }
        consultando = true;
        try {
            const clave = await ctx.modelRegistry.getApiKeyForProvider("openrouter");
            if (!clave) {
                return;
            }
            const base = (modelo.baseUrl || OPENROUTER).replace(/\/+$/, "");
            const respuesta = await fetch(`${base}/key`, {
                headers: { Authorization: `Bearer ${clave}` },
                signal: AbortSignal.timeout(5000),
            });
            const nuevo = respuesta.ok
                ? usoDeOpenRouter(await respuesta.json(), esGratis(modelo))
                : undefined;
            if (nuevo && activa && ctx.model?.provider === "openrouter") {
                ponerUso(nuevo);
            }
        } catch {
            // Sin red o sin respuesta válida: se queda el último valor.
        } finally {
            consultando = false;
        }
    }

    // Sin esperar, para no retrasar a Pi, y nunca dos lecturas a la vez: un
    // aviso que llega durante una lectura la repite al terminar.
    async function leerGit(carpeta: string) {
        if (leyendo) {
            repetir = true;
            return;
        }
        leyendo = true;
        try {
            const ejecutar = pi.exec.bind(pi);
            const [rama, cambio] = await Promise.all([
                leerRama(ejecutar, carpeta),
                ultimoCambio(ejecutar, carpeta),
            ]);
            if (activa) {
                datos.rama = rama;
                datos.cambio = cambio;
                cambiar();
            }
        } catch {
            // Sin git no se muestran la rama ni el archivo.
        } finally {
            leyendo = false;
        }
        if (repetir && activa) {
            repetir = false;
            void leerGit(carpeta);
        }
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }

        activa = true;
        zonasAvisadas = "";
        datos = { carpeta: abreviarCarpeta(ctx.cwd) };
        leerModelo(ctx);
        leerConsumo(ctx);
        // Pi la quita al cambiar de sesión o recargar, sin resolver la promesa.
        void ctx.ui.custom<void>(
            (tui, theme) => {
                redibujar = () => tui.requestRender();
                return {
                    render(ancho) {
                        const idioma = idiomaActual();
                        if (!lineas || ancho !== anchoDibujado || idioma !== idiomaDibujado) {
                            anchoDibujado = ancho;
                            idiomaDibujado = idioma;
                            lineas = [
                                dibujarLinea(datos, ancho, (color, texto) =>
                                    theme.fg(color, texto),
                                ),
                            ];
                            avisarZonas(ancho);
                        }
                        return lineas;
                    },
                    invalidate: () => (lineas = undefined),
                };
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "top-left",
                    width: "100%",
                    nonCapturing: true,
                },
            },
        );
        void leerGit(ctx.cwd);
        void consultarOpenRouter(ctx);
    });

    pi.on("session_shutdown", () => {
        activa = false;
    });

    pi.on("model_select", (_e, ctx) => {
        leerModelo(ctx);
        if (activa) {
            // El uso era del proveedor anterior.
            uso = undefined;
            leerConsumo(ctx);
            void consultarOpenRouter(ctx);
        }
    });
    pi.on("thinking_level_select", (_e, ctx) => leerModelo(ctx));

    // Las suscripciones (Claude, ChatGPT) informan del uso en cada respuesta.
    pi.on("after_provider_response", (e) => {
        const nuevo = activa ? usoDeCabeceras(e.headers) : undefined;
        if (nuevo) {
            ponerUso(nuevo);
        }
    });

    // Momentos en que cambian el contexto o el costo.
    function releerConsumo(_e: unknown, ctx: ExtensionContext) {
        if (activa) {
            leerConsumo(ctx);
        }
    }
    pi.on("message_end", releerConsumo);
    pi.on("session_compact", releerConsumo);
    pi.on("agent_settled", (e, ctx) => {
        releerConsumo(e, ctx);
        if (activa) {
            void consultarOpenRouter(ctx);
        }
    });

    // Momentos en que pueden haber cambiado los archivos o la rama.
    function releerGit(_e: unknown, ctx: ExtensionContext) {
        if (activa) {
            void leerGit(ctx.cwd);
        }
    }
    pi.on("tool_result", releerGit);
    pi.on("agent_end", releerGit);
    pi.on("input", releerGit);
}
