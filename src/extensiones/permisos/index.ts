import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA } from "../../comun/idioma.ts";
import { MODO_INICIAL, modoActual } from "../../comun/modo.ts";
import { EVENTO_PERMISO } from "../../comun/permiso.ts";
import type { AvisoPermiso } from "../../comun/permiso.ts";
import { ejecutaComandos } from "../../comun/shell.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { deniega, leerBandera, permite } from "./autorizado.ts";
import { gestionar } from "./comando.ts";
import { decidir } from "./decision.ts";
import type { Clase } from "./decision.ts";
import { leerPermisos, permitirSiempre, rutaDePermisos } from "./guardados.ts";
import type { Lista } from "./guardados.ts";
import { reglasPara } from "./reglas.ts";
import { ocultarSensibles } from "./sensibles.ts";
import { crearSolicitud } from "./solicitud.ts";
import { textos } from "./textos.ts";

// Lo más largo que se ofrece guardar: una regla que no se lee entera en la
// opción no se sabe qué permite.
const REGLA_MAXIMA = 80;

// Qué se recordaría al permitir siempre; undefined si no se ofrece. Las
// ediciones no: para eso está el modo auto.
function recordable(clase: Clase, herramienta: string, input: unknown) {
    let tipo: keyof Lista;
    let reglas: string[];
    if (ejecutaComandos(herramienta)) {
        tipo = "bash";
        reglas = reglasPara((input as { command: string }).command);
    } else if (clase === "otra") {
        tipo = "tools";
        reglas = [herramienta];
    } else {
        return undefined;
    }
    const nombres = reglas.join(", ");
    return nombres.length <= REGLA_MAXIMA && escaparLinea(nombres) === nombres
        ? { tipo, reglas, nombres }
        : undefined;
}

export function permisos(pi: ExtensionAPI) {
    // Pi vuelve a ejecutar esta función con /new, /resume, /fork y /reload, así
    // que los permisos de sesión no pasan de una sesión a otra.
    const sesion: Lista = { bash: [], tools: [] };
    // write y edit comparten el suyo.
    let archivos = false;
    let bandera = leerBandera(undefined);

    pi.registerFlag("allow", {
        description: 'Allow without asking, comma separated: "edit", commands ("npm test *") or MCP tools',
        type: "string",
    });
    pi.on("session_start", (_e, ctx) => {
        bandera = leerBandera(pi.getFlag("allow"));
        if (ctx.hasUI && !leerPermisos(rutaDePermisos(), ctx.cwd)) {
            ctx.ui.notify(textos().reglas.danado(rutaDePermisos()), "warning");
        }
    });

    function registrar() {
        pi.registerCommand("permissions", {
            description: textos().reglas.descripcion,
            handler: (_argumentos, ctx) => gestionar(ctx),
        });
    }
    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);

    pi.on("tool_call", async (e, ctx) => {
        const { clase, pregunta, detalle } = crearSolicitud(e, ctx.cwd);
        const guardado = leerPermisos(rutaDePermisos(), ctx.cwd);
        // Lo prohibido gana a todo.
        if (guardado && deniega(guardado.deny, e)) {
            return { block: true, reason: textos().denegado };
        }
        // Sin interfaz no se puede cambiar de modo ni preguntar.
        const decision = decidir(clase, ctx.hasUI ? modoActual() : MODO_INICIAL);

        if (decision === "permitir") {
            return;
        }
        if (decision === "bloquear") {
            return { block: true, reason: textos().enPlan };
        }

        const esEdicion = e.toolName === "write" || e.toolName === "edit";
        const siempre = decision === "preguntar-siempre";

        // Ninguna regla salta lo que siempre pregunta.
        if (!siempre) {
            const permitido =
                (guardado !== undefined &&
                    (permite(guardado.allow, e) ||
                        permite(bandera.lista, e) ||
                        (clase === "editar" && bandera.editar))) ||
                permite(sesion, e) ||
                (esEdicion && archivos);
            if (permitido) {
                return;
            }
        }
        if (!ctx.hasUI) {
            return { block: true, reason: textos().sinInterfaz(e.toolName) };
        }

        // Los mismos para preguntar y para reconocer la respuesta.
        const { unaVez, sesion: enSesion, bloquear, rechazado, siempreAqui } = textos();
        const regla = siempre ? undefined : recordable(clase, e.toolName, e.input);
        const paraSiempre = regla && siempreAqui(regla.nombres);
        const avisar = (estado: AvisoPermiso["estado"]) =>
            pi.events.emit(EVENTO_PERMISO, { estado, herramienta: e.toolName } satisfies AvisoPermiso);
        avisar("pregunta");
        let respuesta: string | undefined;
        try {
            respuesta = await ctx.ui.select(
                `${pregunta}\n\n${detalle}`,
                siempre
                    ? [unaVez, bloquear]
                    : [unaVez, enSesion, ...(paraSiempre ? [paraSiempre] : []), bloquear],
                {
                    blockedKind: "permission",
                    ...(ctx.signal && { signal: ctx.signal }),
                },
            );
        } finally {
            avisar("respondida");
        }

        const guardar = paraSiempre !== undefined && respuesta === paraSiempre;
        if (respuesta === enSesion || guardar) {
            if (esEdicion) {
                archivos = true;
            } else if (ejecutaComandos(e.toolName)) {
                sesion.bash.push(...reglasPara((e.input as { command: string }).command));
            } else {
                sesion.tools.push(e.toolName);
            }
            if (guardar && regla) {
                try {
                    permitirSiempre(rutaDePermisos(), ctx.cwd, regla.tipo, regla.reglas);
                } catch {
                    ctx.ui.notify(textos().reglas.sinGuardar(rutaDePermisos()), "warning");
                }
            }
        } else if (respuesta !== unaVez) {
            // Incluye Esc y la cancelación de la petición.
            return { block: true, reason: rechazado };
        }
    });

    // Buscar es libre, pero no es otra forma de leer un .env sin permiso. Si el
    // usuario permitió buscar justo en él, se deja como está.
    pi.on("tool_result", (e, ctx) => {
        if (e.toolName !== "grep" || crearSolicitud(e, ctx.cwd).clase === "claves") {
            return;
        }
        const encontrados = new Set<string>();
        const content = e.content.map((parte) => {
            const limpio = parte.type === "text" ? ocultarSensibles(parte.text) : undefined;
            limpio?.archivos.forEach((archivo) => encontrados.add(archivo));
            return limpio ? { type: "text" as const, text: limpio.texto } : parte;
        });
        if (encontrados.size > 0) {
            content.push({ type: "text", text: textos().ocultas([...encontrados].join(", ")) });
            return { content };
        }
    });
}
