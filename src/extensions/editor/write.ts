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

// What is used of each pi component, which is not in its types.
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
 * With Ctrl+G, in full screen, pi first dumps the conversation to the terminal, and on closing
 * qode it was still there, above the farewell. Here the editor is opened without dumping it.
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
            // Editors end the file with a newline.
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
