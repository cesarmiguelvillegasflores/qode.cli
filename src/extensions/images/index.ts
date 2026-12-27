import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { detectSupportedImageMimeTypeFromFile } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getCapabilities, getCellDimensions, getKeybindings, truncateToWidth } from "@earendil-works/pi-tui";
import type { Component, EditorComponent } from "@earendil-works/pi-tui";
import { imageLines } from "../../shared/kitty.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { changeMarkers, isPastedImage, markerAtEnd, markersOf, lastMarker } from "./markers.ts";
import { arrange, cellsFor, loadPicture } from "./preview.ts";
import type { Picture, Thumbnail } from "./preview.ts";
import { texts } from "./texts.ts";

const WIDGET = "qode-images";
// The rows of a thumbnail; fewer on a short terminal.
const ROWS = { tall: 6, short: 3, from: 30 };

// Pi saves the pasted image in a temporary file and writes its path in the chat, so the model
// decides to open it. Here "[Image 1]" is written, its thumbnail shows above the chat and, on
// sending the message, the image goes with it.
export function images(pi: ExtensionAPI) {
    // They last the whole session: a message can be recalled with ↑ and sent again.
    const paths = new Map<number, string>();
    // Their thumbnails; null while loading or if it could not be.
    const pictures = new Map<number, Picture | null>();
    let lastOne = 0;
    // Those of the message that is about to start a turn.
    let toTell: string | undefined;
    let remove: (() => void)[] = [];

    function dress(editor: EditorComponent) {
        remove.push(
            wrapMethod(editor, "insertTextAtCursor", (insertText) => (text) => {
                // A "!" command needs the path.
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

    // What must be deleted to remove the marker right before the cursor.
    function markerLength(editor: EditorComponent) {
        // It is not in the editors' common type.
        const { getCursor } = editor as { getCursor?(): { line: number; col: number } };
        const cursor = getCursor?.call(editor);
        const line = cursor && editor.getText().split("\n")[cursor.line];
        const marker = line === undefined ? undefined : markerAtEnd(line.slice(0, cursor!.col));
        return marker && paths.has(marker.num) ? marker.long : 1;
    }

    // Above the chat, what the message being written carries.
    function showPreview(ctx: ExtensionContext) {
        ctx.ui.setWidget(WIDGET, (tui, theme) => {
            const isFree = noQuestions(tui);
            return {
                invalidate() {},
                render(width: number) {
                    const named = markersOf(ctx.ui.getEditorText()).filter((num) => paths.has(num));
                    if (named.length === 0 || !isFree()) {
                        return [];
                    }
                    const most = tui.terminal.rows >= ROWS.from ? ROWS.tall : ROWS.short;
                    const isDrawn = getCapabilities().images === "kitty";
                    const thumbnails = named.flatMap((num): Thumbnail[] => {
                        const picture = pictures.get(num);
                        if (picture === undefined) {
                            pictures.set(num, null);
                            void loadPicture(paths.get(num)!).then((loaded) => {
                                pictures.set(num, loaded ?? null);
                                tui.requestRender();
                            });
                        }
                        if (!picture) {
                            return [];
                        }
                        const label = `${texts().marker(num)} ${picture.width}×${picture.height}`;
                        if (!isDrawn) {
                            return [{ lines: [], columns: 0, label: `▣ ${label}` }];
                        }
                        const { columns, rows } = cellsFor(picture, getCellDimensions(), most, width - 2);
                        const lines = imageLines(tui, paths.get(num)!, columns, rows, () => ({ png: picture.png }));
                        return [{ lines, columns, label }];
                    });
                    return arrange(thumbnails, width - 2, (label) => theme.fg("muted", label)).map((line) =>
                        truncateToWidth(` ${line}`, width),
                    );
                },
            };
        });
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        lastOne = lastMarker(ctx.sessionManager.getEntries());
        showPreview(ctx);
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
        // Those another extension puts later.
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
            // For when using it is asked for, such as a logo to copy into the project.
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

// undefined if it is gone or is not an image. Pi shrinks it if needed.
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
