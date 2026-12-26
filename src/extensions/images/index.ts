import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { detectSupportedImageMimeTypeFromFile } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { getKeybindings } from "@earendil-works/pi-tui";
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { wrapMethod } from "../../shared/wrap.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, isEditor, getTui } from "../../shared/tui.ts";
import { changeMarkers, isPastedImage, markerAtEnd, markersOf, lastMarker } from "./markers.ts";
import { texts } from "./texts.ts";

// Pi guarda la imagen que se pega en un archivo temporal y escribe su ruta en el chat,
// para que el modelo decida abrirla. Aquí se escribe «[Imagen 1]» y, al enviar el
// mensaje, la imagen va con él.
export function images(pi: ExtensionAPI) {
    // Duran toda la sesión: un mensaje se puede recuperar con ↑ y volver a enviar.
    const paths = new Map<number, string>();
    let lastOne = 0;
    // Las del mensaje que está a punto de empezar un turno.
    let toTell: string | undefined;
    let remove: (() => void)[] = [];

    function dress(editor: EditorComponent) {
        remove.push(
            wrapMethod(editor, "insertTextAtCursor", (insertText) => (text) => {
                // En un comando de «!» hace falta la ruta.
                if (!isPastedImage(text, tmpdir()) || editor.getText().trimStart().startsWith("!")) {
                    insertText(text);
                    return;
                }
                lastOne++;
                paths.set(lastOne, text);
                insertText(`${texts().marker(lastOne)} `);
            }),
            wrapMethod(editor, "handleInput", (handleEvent) => (data) => {
                const times = getKeybindings().matches(data, "tui.editor.deleteCharBackward")
                    ? markerLength(editor)
                    : 1;
                for (let i = 0; i < times; i++) {
                    handleEvent(data);
                }
            }),
        );
    }

    // Lo que hay que borrar para quitar la marca que está justo antes del cursor.
    function markerLength(editor: EditorComponent) {
        // No está en el tipo común de los editores.
        const { getCursor } = editor as { getCursor?(): { line: number; col: number } };
        const cursor = getCursor?.call(editor);
        const line = cursor && editor.getText().split("\n")[cursor.line];
        const marker = line === undefined ? undefined : markerAtEnd(line.slice(0, cursor!.col));
        return marker && paths.has(marker.num) ? marker.long : 1;
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        lastOne = lastMarker(ctx.sessionManager.getEntries());
        const container = findContainer(getTui(ctx));
        if (!container) {
            return;
        }
        const dressed = new Set<Component>();
        const lookAt = (component: Component) => {
            if (isEditor(component) && !dressed.has(component)) {
                dressed.add(component);
                dress(component);
            }
        };
        container.children.forEach(lookAt);
        // Los que ponga después otra extensión.
        remove.push(
            wrapMethod(container, "addChild", (append) => (component) => {
                lookAt(component);
                append(component);
            }),
        );
    });
    pi.on("session_shutdown", () => {
        remove.forEach((undo) => undo());
        remove = [];
    });

    pi.on("input", async (event, ctx) => {
        const numbers = markersOf(event.text).filter((num) => paths.has(num));
        if (numbers.length === 0) {
            return undefined;
        }
        const t = texts();
        if (ctx.model && !ctx.model.input.includes("image")) {
            ctx.ui.notify(t.unsupported(escapeLine(ctx.model.name)), "warning");
            return { action: "transform", text: changeMarkers(event.text, (num) => paths.get(num)) };
        }

        const attached = [...(event.images ?? [])];
        const readOnes: string[] = [];
        for (const num of numbers) {
            const path = paths.get(num)!;
            const image = await readImage(path);
            if (image) {
                attached.push(image);
                readOnes.push(`- ${t.marker(num)}: ${JSON.stringify(path)}`);
            } else {
                ctx.ui.notify(t.unread(t.marker(num)), "warning");
            }
        }
        if (readOnes.length > 0) {
            // Para cuando se pida usarla, como un logo que copiar al proyecto.
            const note = `The images attached to the user's message, in order, are also saved as files:\n${readOnes.join("\n")}`;
            if (event.streamingBehavior) {
                void pi.sendMessage(message(note), { deliverAs: event.streamingBehavior });
            } else {
                toTell = note;
            }
        }
        return { action: "transform", text: event.text, images: attached };
    });

    pi.on("before_agent_start", () => {
        const note = toTell;
        toTell = undefined;
        return note === undefined ? undefined : { message: message(note) };
    });
}

const message = (content: string) => ({ customType: "qode-images", content, display: false });

// undefined si ya no está o no es una imagen. Pi la reduce si hace falta.
async function readImage(path: string) {
    try {
        const mimeType = await detectSupportedImageMimeTypeFromFile(path);
        return mimeType
            ? { type: "image" as const, data: (await readFile(path)).toString("base64"), mimeType }
            : undefined;
    } catch {
        return undefined;
    }
}
