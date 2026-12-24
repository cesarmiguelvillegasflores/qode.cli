import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type {
    ExtensionAPI,
    ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { ARCHIVO_USO, crearMemoria } from "./memoria.ts";
import type { MemoriaDeUso } from "./memoria.ts";
import { colorEnDegradado } from "./degradado.ts";
import { consultarUso, planDe, sePuedeConsultar } from "./planes.ts";
import { usoDeCabeceras, usoVigente } from "./uso.ts";
import type { Uso } from "./uso.ts";
import { crearVelocimetro } from "./velocidad.ts";
import { abreviarCarpeta } from "../../comun/carpeta.ts";
import { consumoDeSesion } from "../../comun/consumo.ts";
import { leerRama } from "../../comun/git.ts";
import { idiomaActual } from "../../comun/idioma.ts";
import { EVENTO_LATERAL } from "../../comun/lateral.ts";
import type { AvisoLateral } from "../../comun/lateral.ts";
import { modeloReal } from "../../comun/modelo.ts";
import { pintarCon } from "../../comun/papeles.ts";
import { EVENTO_ZONAS, claveDeZonas } from "../../comun/zonas.ts";
import type { AvisoZonas } from "../../comun/zonas.ts";
import { dibujarLinea, zonasDeLinea } from "./linea.ts";
import type { Datos } from "./linea.ts";

// Cada cuánto se pregunta el uso del plan y se rehace la cuenta atrás.
const CADA_MINUTO = 60_000;
// Mientras el modelo escribe, el consumo se redibuja como mucho así de seguido.
const EN_VIVO = 250;

// Pi vuelve a ejecutar la extensión al cambiar de sesión, y Anthropic responde
// 429 si se le pregunta seguido: lo sabido vive fuera, en el proceso y en un
// archivo, para que una sesión nueva, otra ventana de qode o el modelo al que
// se vuelve muestre el uso al momento.
const USO_CONOCIDO = crearMemoria(() => join(getAgentDir(), ARCHIVO_USO));

// Pi no tiene una zona fija arriba: la línea es un overlay sin foco anclado a
// la primera fila, que tapa la fila de la conversación que haya debajo.
export function barra(pi: ExtensionAPI, memoria: MemoriaDeUso = USO_CONOCIDO) {
    let datos: Datos = { carpeta: "" };
    // Pi pide el overlay en cada fotograma: se guarda hasta que algo cambie.
    let lineas: string[] | undefined;
    let anchoDibujado = 0;
    let idiomaDibujado = idiomaActual();
    let logoDibujado: string | undefined;
    let zonasAvisadas = "";
    let redibujar = () => {};
    let conLateral = false;
    let activa = false;
    let leyendo = false;
    let repetir = false;
    let uso: Uso | undefined;
    let consultando = false;
    let reconsultar = false;
    // Lo gastado en los mensajes ya guardados y en el que se está escribiendo.
    let costoGuardado = 0;
    let costoEnCurso = 0;
    const velocimetro = crearVelocimetro();
    let pendiente: ReturnType<typeof setTimeout> | undefined;
    let ultimoEnVivo = 0;
    let reloj: ReturnType<typeof setInterval> | undefined;

    function cambiar() {
        lineas = undefined;
        redibujar();
    }

    pi.events.on(EVENTO_LATERAL, (aviso) => {
        conLateral = (aviso as AvisoLateral).visible;
        datos.conLateral = conLateral;
        cambiar();
    });

    // Dice a la bienvenida dónde quedó cada segmento, solo cuando cambia.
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
    // medir. Contar el costo recorre toda la sesión, así que solo se hace al
    // terminar un mensaje, no mientras se escribe.
    function leerConsumo(ctx: ExtensionContext, recontar = true) {
        if (recontar) {
            costoGuardado = consumoDeSesion(ctx.sessionManager.getEntries()).costo;
        }
        datos.consumo = modeloReal(ctx)
            ? {
                  contexto: ctx.getContextUsage()?.percent ?? null,
                  costo: costoGuardado + costoEnCurso,
                  velocidad: velocimetro.velocidad,
                  uso: usoVigente(uso, Date.now()),
                  ahora: Date.now(),
              }
            : undefined;
        cambiar();
    }

    // Para el tiempo real: agrupa los avisos seguidos en un solo redibujado.
    function leerEnVivo(ctx: ExtensionContext) {
        if (pendiente) {
            return;
        }
        const espera = Math.max(0, EN_VIVO - (Date.now() - ultimoEnVivo));
        pendiente = setTimeout(() => {
            pendiente = undefined;
            ultimoEnVivo = Date.now();
            if (activa) {
                leerConsumo(ctx, false);
            }
        }, espera);
    }

    function ponerUso(nuevo: Uso | undefined) {
        uso = nuevo;
        if (datos.consumo) {
            datos.consumo.uso = usoVigente(nuevo, Date.now());
        }
        cambiar();
    }

    // Lo sabido del plan del modelo actual, mientras llega el dato nuevo.
    function recordarUso(ctx: ExtensionContext) {
        const modelo = modeloReal(ctx);
        uso = modelo ? memoria.recordar(planDe(modelo))?.uso : undefined;
    }

    function guardarUso(ctx: ExtensionContext, nuevo: Uso) {
        const modelo = modeloReal(ctx);
        if (modelo) {
            void memoria.guardar(planDe(modelo), nuevo);
        }
        ponerUso(nuevo);
    }

    // Lo que otra ventana de qode supo después, o lo guardado al cerrar.
    async function traerUso(ctx: ExtensionContext) {
        await memoria.actualizar();
        const modelo = activa ? modeloReal(ctx) : undefined;
        const recuerdo = modelo ? memoria.recordar(planDe(modelo)) : undefined;
        if (recuerdo && recuerdo.uso !== uso) {
            ponerUso(recuerdo.uso);
        }
    }

    // Los proveedores que lo permiten informan del uso sin enviar un mensaje:
    // se les pregunta al empezar, al cambiar de modelo, tras cada turno y cada
    // minuto. Nunca dos consultas a la vez: si el modelo cambia durante una,
    // se pregunta otra vez al terminar.
    async function consultarPlan(ctx: ExtensionContext) {
        const modelo = modeloReal(ctx);
        if (consultando) {
            reconsultar = true;
            return;
        }
        if (!modelo || !sePuedeConsultar(modelo, ctx.modelRegistry)) {
            return;
        }
        consultando = true;
        try {
            const nuevo = await consultarUso(modelo, ctx.modelRegistry);
            const actual = modeloReal(ctx);
            if (nuevo && activa && actual && planDe(actual) === planDe(modelo)) {
                guardarUso(ctx, nuevo);
            }
        } catch {
            // Sin red, sin respuesta válida o con 429: se queda lo sabido.
        } finally {
            consultando = false;
        }
        if (reconsultar && activa) {
            reconsultar = false;
            void consultarPlan(ctx);
        }
    }

    function detenerRelojes() {
        clearInterval(reloj);
        clearTimeout(pendiente);
        reloj = undefined;
        pendiente = undefined;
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
            const rama = await leerRama(pi.exec.bind(pi), carpeta);
            if (activa) {
                datos.rama = rama;
                cambiar();
            }
        } catch {
            // Sin git no se muestra la rama.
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
        datos = { carpeta: abreviarCarpeta(ctx.cwd), conLateral };
        recordarUso(ctx);
        leerModelo(ctx);
        leerConsumo(ctx);
        // Pi la quita al cambiar de sesión o recargar, sin resolver la promesa.
        void ctx.ui.custom<void>(
            (tui, theme) => {
                redibujar = () => tui.requestRender();
                return {
                    render(ancho) {
                        const idioma = idiomaActual();
                        // Puede cambiar con el borde del chat, sin avisar.
                        const logo = pintarCon(tui, theme, "logo", "■");
                        if (!lineas || ancho !== anchoDibujado || idioma !== idiomaDibujado || logo !== logoDibujado) {
                            anchoDibujado = ancho;
                            idiomaDibujado = idioma;
                            logoDibujado = logo;
                            lineas = [
                                dibujarLinea(datos, ancho, (color, texto) =>
                                    typeof color === "number"
                                        ? theme.style(texto, { fg: colorEnDegradado(theme.colors, color) })
                                        : pintarCon(tui, theme, color, texto),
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
        void traerUso(ctx);
        void consultarPlan(ctx);
        detenerRelojes();
        reloj = setInterval(() => {
            if (activa) {
                // También rehace la cuenta atrás hasta cada reinicio.
                leerConsumo(ctx, false);
                void traerUso(ctx);
                void consultarPlan(ctx);
            }
        }, CADA_MINUTO);
        // Que el reloj no impida a qode terminar.
        reloj.unref();
    });

    pi.on("session_shutdown", () => {
        activa = false;
        detenerRelojes();
    });

    pi.on("model_select", (_e, ctx) => {
        leerModelo(ctx);
        if (activa) {
            // El uso era del proveedor anterior.
            recordarUso(ctx);
            velocimetro.olvidar();
            leerConsumo(ctx);
            void consultarPlan(ctx);
        }
    });
    pi.on("thinking_level_select", (_e, ctx) => leerModelo(ctx));

    // Las suscripciones (Claude, ChatGPT) informan del uso en cada respuesta.
    pi.on("after_provider_response", (e, ctx) => {
        const nuevo = activa ? usoDeCabeceras(e.headers, Date.now()) : undefined;
        if (nuevo) {
            guardarUso(ctx, nuevo);
        }
    });

    // Momentos en que cambian el contexto o el costo.
    function releerConsumo(_e: unknown, ctx: ExtensionContext) {
        if (activa) {
            leerConsumo(ctx);
        }
    }
    pi.on("message_start", (e) => {
        if (e.message.role === "assistant") {
            velocimetro.empezar();
        }
    });
    pi.on("message_end", (e, ctx) => {
        costoEnCurso = 0;
        if (e.message.role === "assistant") {
            velocimetro.terminar(e.message);
        }
        releerConsumo(e, ctx);
    });
    pi.on("session_compact", releerConsumo);
    pi.on("agent_settled", (e, ctx) => {
        releerConsumo(e, ctx);
        if (activa) {
            void consultarPlan(ctx);
        }
    });

    // En tiempo real: lo que cuesta la respuesta mientras se escribe.
    pi.on("message_update", (e, ctx) => {
        if (!activa) {
            return;
        }
        velocimetro.escribir();
        const usoMensaje = (e.message as { usage?: { cost?: { total?: number } } }).usage;
        costoEnCurso = usoMensaje?.cost?.total ?? costoEnCurso;
        leerEnVivo(ctx);
    });


    // Momentos en que pueden haber cambiado los archivos o la rama.
    function releerGit(_e: unknown, ctx: ExtensionContext) {
        if (activa) {
            void leerGit(ctx.cwd);
        }
    }
    // Un resultado de herramienta también ocupa contexto.
    pi.on("tool_result", (e, ctx) => {
        releerGit(e, ctx);
        if (activa) {
            leerEnVivo(ctx);
        }
    });
    pi.on("agent_end", releerGit);
    pi.on("input", releerGit);
}
