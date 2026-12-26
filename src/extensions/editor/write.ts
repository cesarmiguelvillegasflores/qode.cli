import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExtensionEditorComponent, InteractiveMode } from "@earendil-works/pi-coding-agent";
import type { SettingsManager } from "@earendil-works/pi-coding-agent";
import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import { lendTerminal } from "../../shared/terminal.ts";
import { escapeLine } from "../../shared/text.ts";
import { fromSystem, thisMachine } from "./catalog.ts";
import { texts } from "./texts.ts";

// Lo que se usa de cada componente de Pi, que no está en sus tipos.
interface Chat {
    ui: TUI;
    editor: EditorComponent;
    settingsManager: SettingsManager;
    showStatus(text: string): void;
}
interface Field {
    tui: TUI;
    editor: EditorComponent;
    externalEditorCommand: string;
    externalEditorStatus: { setText(text: string): void };
}

/**
 * Con Ctrl+G, en pantalla completa, Pi vuelca antes la conversación en la terminal, y al
 * cerrar qode seguía ahí, encima de la despedida. Aquí se abre el editor sin volcarla.
 */
export function writeWithoutFlush() {
    replaceIt(InteractiveMode.prototype, async function (this: Chat) {
        const command = this.settingsManager.getExternalEditorCommand();
        await write(this.ui, this.editor, command, (failure) => failure !== "" && this.showStatus(failure));
    });
    replaceIt(ExtensionEditorComponent.prototype, async function (this: Field) {
        await write(this.tui, this.editor, this.externalEditorCommand, (failure) =>
            this.externalEditorStatus.setText(failure),
        );
    });
}

function replaceIt<T>(prototypeOf: object, open: (this: T) => Promise<void>) {
    Object.assign(prototypeOf, { handleOpenExternalEditor: open });
}

async function write(tui: TUI, editor: EditorComponent, command: string, say: (failure: string) => void) {
    const t = texts();
    const [program, ...args] = command.trim().split(/\s+/);
    const known = fromSystem(thisMachine(), command);
    const name = escapeLine(known?.name ?? program!);
    let folder: string | undefined;
    try {
        folder = await mkdtemp(join(tmpdir(), "qode-message-"));
        const path = join(folder, "prompt.md");
        await writeFile(path, editor.getExpandedText?.() ?? editor.getText());
        const failure = await lendTerminal(
            tui,
            { program: program!, args: [...args, path], folder: process.cwd() },
            known?.windowInfo ? t.isWaiting(name) : undefined,
        );
        if (failure === undefined) {
            // Los editores acaban el archivo con un salto de línea.
            editor.setText((await readFile(path, "utf8")).replace(/^\uFEFF/, "").replace(/\r?\n$/, ""));
        }
        say(failure === undefined ? "" : t.failure(name, escapeLine(failure)));
    } catch (error) {
        say(t.failure(name, escapeLine(error instanceof Error ? error.message : String(error))));
    } finally {
        if (folder !== undefined) {
            await rm(folder, { recursive: true, force: true }).catch(() => {});
        }
    }
    tui.requestRender();
}
