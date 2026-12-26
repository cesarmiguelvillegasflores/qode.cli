import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { detectSupportedImageMimeTypeFromFile } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getKeybindings } from "@earendil-works/pi-tui";
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { envolver } from "../../comun/envolver.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { buscarContenedor, esEditor, obtenerTui } from "../../comun/tui.ts";
import { cambiarMarcas, esImagenPegada, marcaAlFinal, marcasDe, ultimaMarca } from "./marcas.ts";
import { textos } from "./textos.ts";

// Pi guarda la imagen que se pega en un archivo temporal y escribe su ruta en el chat,
// para que el modelo decida abrirla. Aquí se escribe «[Imagen 1]» y, al enviar el
// mensaje, la imagen va con él.
export function imagenes(pi: ExtensionAPI) {
    // Duran toda la sesión: un mensaje se puede recuperar con ↑ y volver a enviar.
    const rutas = new Map<number, string>();
    let ultima = 0;
    // Las del mensaje que está a punto de empezar un turno.
    let porContar: string | undefined;
    let quitar: (() => void)[] = [];

    function vestir(editor: EditorComponent) {
        quitar.push(
            envolver(editor, "insertTextAtCursor", (insertar) => (texto) => {
                // En un comando de «!» hace falta la ruta.
                if (!esImagenPegada(texto, tmpdir()) || editor.getText().trimStart().startsWith("!")) {
                    insertar(texto);
                    return;
                }
                ultima++;
                rutas.set(ultima, texto);
                insertar(`${textos().marca(ultima)} `);
            }),
            envolver(editor, "handleInput", (atender) => (datos) => {
                const veces = getKeybindings().matches(datos, "tui.editor.deleteCharBackward")
                    ? largoDeMarca(editor)
                    : 1;
                for (let i = 0; i < veces; i++) {
                    atender(datos);
                }
            }),
        );
    }

    // Lo que hay que borrar para quitar la marca que está justo antes del cursor.
    function largoDeMarca(editor: EditorComponent) {
        // No está en el tipo común de los editores.
        const { getCursor } = editor as { getCursor?(): { line: number; col: number } };
        const cursor = getCursor?.call(editor);
        const linea = cursor && editor.getText().split("\n")[cursor.line];
        const marca = linea === undefined ? undefined : marcaAlFinal(linea.slice(0, cursor!.col));
        return marca && rutas.has(marca.numero) ? marca.largo : 1;
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        ultima = ultimaMarca(ctx.sessionManager.getEntries());
        const contenedor = buscarContenedor(obtenerTui(ctx));
        if (!contenedor) {
            return;
        }
        const vestidos = new Set<Component>();
        const mirar = (componente: Component) => {
            if (esEditor(componente) && !vestidos.has(componente)) {
                vestidos.add(componente);
                vestir(componente);
            }
        };
        contenedor.children.forEach(mirar);
        // Los que ponga después otra extensión.
        quitar.push(
            envolver(contenedor, "addChild", (agregar) => (componente) => {
                mirar(componente);
                agregar(componente);
            }),
        );
    });
    pi.on("session_shutdown", () => {
        quitar.forEach((deshacer) => deshacer());
        quitar = [];
    });

    pi.on("input", async (evento, ctx) => {
        const numeros = marcasDe(evento.text).filter((numero) => rutas.has(numero));
        if (numeros.length === 0) {
            return undefined;
        }
        const t = textos();
        if (ctx.model && !ctx.model.input.includes("image")) {
            ctx.ui.notify(t.sinSoporte(escaparLinea(ctx.model.name)), "warning");
            return { action: "transform", text: cambiarMarcas(evento.text, (numero) => rutas.get(numero)) };
        }

        const adjuntas = [...(evento.images ?? [])];
        const leidas: string[] = [];
        for (const numero of numeros) {
            const ruta = rutas.get(numero)!;
            const imagen = await leerImagen(ruta);
            if (imagen) {
                adjuntas.push(imagen);
                leidas.push(`- ${t.marca(numero)}: ${JSON.stringify(ruta)}`);
            } else {
                ctx.ui.notify(t.sinLeer(t.marca(numero)), "warning");
            }
        }
        if (leidas.length > 0) {
            // Para cuando se pida usarla, como un logo que copiar al proyecto.
            const nota = `The images attached to the user's message, in order, are also saved as files:\n${leidas.join("\n")}`;
            if (evento.streamingBehavior) {
                void pi.sendMessage(mensaje(nota), { deliverAs: evento.streamingBehavior });
            } else {
                porContar = nota;
            }
        }
        return { action: "transform", text: evento.text, images: adjuntas };
    });

    pi.on("before_agent_start", () => {
        const nota = porContar;
        porContar = undefined;
        return nota === undefined ? undefined : { message: mensaje(nota) };
    });
}

const mensaje = (content: string) => ({ customType: "qode-images", content, display: false });

// undefined si ya no está o no es una imagen. Pi la reduce si hace falta.
async function leerImagen(ruta: string) {
    try {
        const mimeType = await detectSupportedImageMimeTypeFromFile(ruta);
        return mimeType
            ? { type: "image" as const, data: (await readFile(ruta)).toString("base64"), mimeType }
            : undefined;
    } catch {
        return undefined;
    }
}
