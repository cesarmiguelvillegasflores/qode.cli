import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA, IDIOMAS, esIdioma, ponerIdioma } from "../../comun/idioma.ts";
import type { Idioma } from "../../comun/idioma.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { ARCHIVO_AJUSTES, guardarIdioma, leerIdioma } from "./ajuste.ts";
import { instruccionDeIdioma } from "./respuestas.ts";
import { idiomaDelSistema } from "./sistema.ts";
import { NOMBRES, textos } from "./textos.ts";

// Un cambio que no se pudo guardar: vale hasta cerrar qode, también tras /new
// o /reload, que vuelven a ejecutar la extensión.
let sinGuardar: Idioma | undefined;

// El idioma de qode, con /language. Debe ser la primera extensión: las demás
// registran sus comandos ya en el idioma que se fija aquí.
export function idioma(pi: ExtensionAPI) {
    const ruta = join(getAgentDir(), ARCHIVO_AJUSTES);
    let elegido = sinGuardar ?? leerIdioma(ruta);
    ponerIdioma(elegido ?? idiomaDelSistema(process.env));

    // Solo si el usuario lo eligió: el del sistema no dice en qué idioma
    // quiere hablar con el modelo.
    pi.on("before_agent_start", (evento) => {
        if (elegido) {
            evento.systemPromptOptions.sections["reply_language"] = instruccionDeIdioma(elegido);
        }
    });

    function registrar() {
        pi.registerCommand("language", {
            description: textos().descripcion,
            getArgumentCompletions: (prefijo) => {
                const escrito = prefijo.trim();
                // Ya completo no se sugiere: Enter aceptaría la sugerencia en
                // vez de ejecutar el comando.
                const opciones = IDIOMAS.filter(
                    (id) => id.startsWith(escrito) && id !== escrito,
                ).map((id) => ({ value: id, label: id, description: NOMBRES[id] }));
                return opciones.length > 0 ? opciones : null;
            },
            handler: async (argumentos, ctx) => {
                const valor = argumentos.trim().toLowerCase() || (await preguntar(ctx));
                if (esIdioma(valor)) {
                    cambiar(valor, ctx);
                } else if (valor) {
                    ctx.ui.notify(
                        textos().desconocido(escaparLinea(valor), IDIOMAS.join(", ")),
                        "error",
                    );
                }
            },
        });
    }

    async function preguntar(ctx: ExtensionCommandContext) {
        const respuesta = await ctx.ui.select(
            textos().titulo,
            IDIOMAS.map((id) => NOMBRES[id]),
        );
        return IDIOMAS.find((id) => NOMBRES[id] === respuesta);
    }

    function cambiar(nuevo: Idioma, ctx: ExtensionCommandContext) {
        elegido = nuevo;
        ponerIdioma(nuevo);
        // Pi copia la descripción al registrar un comando: cada extensión
        // registra otra vez los suyos y después Pi rehace la lista.
        pi.events.emit(EVENTO_IDIOMA, nuevo);
        ctx.ui.addAutocompleteProvider((actual) => actual);
        try {
            guardarIdioma(ruta, nuevo);
            sinGuardar = undefined;
            ctx.ui.notify(textos().cambiado, "info");
        } catch (error) {
            sinGuardar = nuevo;
            const motivo = error instanceof Error ? error.message : String(error);
            ctx.ui.notify(textos().sinGuardar(escaparLinea(motivo)), "warning");
        }
    }

    registrar();
    pi.events.on(EVENTO_IDIOMA, registrar);
}
