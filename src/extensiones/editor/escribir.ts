import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExtensionEditorComponent, InteractiveMode } from "@earendil-works/pi-coding-agent";
import type { SettingsManager } from "@earendil-works/pi-coding-agent";
import type { EditorComponent, TUI } from "@earendil-works/pi-tui";
import { prestarTerminal } from "../../comun/terminal.ts";
import { escaparLinea } from "../../comun/texto.ts";
import { delSistema, esteEquipo } from "./catalogo.ts";
import { textos } from "./textos.ts";

// Lo que se usa de cada componente de Pi, que no está en sus tipos.
interface Chat {
    ui: TUI;
    editor: EditorComponent;
    settingsManager: SettingsManager;
    showStatus(texto: string): void;
}
interface Campo {
    tui: TUI;
    editor: EditorComponent;
    externalEditorCommand: string;
    externalEditorStatus: { setText(texto: string): void };
}

/**
 * Con Ctrl+G, en pantalla completa, Pi vuelca antes la conversación en la terminal, y al
 * cerrar qode seguía ahí, encima de la despedida. Aquí se abre el editor sin volcarla.
 */
export function escribirSinVolcar() {
    reemplazar(InteractiveMode.prototype, async function (this: Chat) {
        const comando = this.settingsManager.getExternalEditorCommand();
        await escribir(this.ui, this.editor, comando, (fallo) => fallo !== "" && this.showStatus(fallo));
    });
    reemplazar(ExtensionEditorComponent.prototype, async function (this: Campo) {
        await escribir(this.tui, this.editor, this.externalEditorCommand, (fallo) =>
            this.externalEditorStatus.setText(fallo),
        );
    });
}

function reemplazar<T>(prototipo: object, abrir: (this: T) => Promise<void>) {
    Object.assign(prototipo, { handleOpenExternalEditor: abrir });
}

async function escribir(tui: TUI, editor: EditorComponent, comando: string, decir: (fallo: string) => void) {
    const t = textos();
    const [programa, ...args] = comando.trim().split(/\s+/);
    const conocido = delSistema(esteEquipo(), comando);
    const nombre = escaparLinea(conocido?.nombre ?? programa!);
    let carpeta: string | undefined;
    try {
        carpeta = await mkdtemp(join(tmpdir(), "qode-mensaje-"));
        const ruta = join(carpeta, "prompt.md");
        await writeFile(ruta, editor.getExpandedText?.() ?? editor.getText());
        const fallo = await prestarTerminal(
            tui,
            { programa: programa!, args: [...args, ruta], carpeta: process.cwd() },
            conocido?.ventana ? t.esperando(nombre) : undefined,
        );
        if (fallo === undefined) {
            // Los editores acaban el archivo con un salto de línea.
            editor.setText((await readFile(ruta, "utf8")).replace(/^\uFEFF/, "").replace(/\r?\n$/, ""));
        }
        decir(fallo === undefined ? "" : t.fallo(nombre, escaparLinea(fallo)));
    } catch (error) {
        decir(t.fallo(nombre, escaparLinea(error instanceof Error ? error.message : String(error))));
    } finally {
        if (carpeta !== undefined) {
            await rm(carpeta, { recursive: true, force: true }).catch(() => {});
        }
    }
    tui.requestRender();
}
