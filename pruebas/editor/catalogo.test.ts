import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { guardarEditorPropio, leerEditorPropio } from "../../src/comun/editorPropio.ts";
import { escribirEnElElegido } from "../../src/extensiones/editor/mensaje.ts";
import { delSistema, instalados } from "../../src/extensiones/editor/catalogo.ts";

const OPCIONES = { skip: process.platform === "win32" };

// Un equipo con esos programas en su PATH.
function equipo(t: TestContext, programas: string[], entorno: NodeJS.ProcessEnv = {}) {
    const casa = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(casa, { recursive: true, force: true }));
    const escribir = (ruta: string, texto = "") => {
        mkdirSync(dirname(join(casa, ruta)), { recursive: true });
        writeFileSync(join(casa, ruta), texto, { mode: 0o755 });
    };
    programas.forEach((programa) => escribir(`bin/${programa}`));
    return { escribir, equipo: { casa, windows: false, entorno: { PATH: `/no-existe:${join(casa, "bin")}`, ...entorno } } };
}

test("encuentra los instalados y sabe abrir cada uno en su línea", OPCIONES, (t) => {
    const { equipo: e } = equipo(t, ["zeditor", "nvim", "hx", "code"]);
    assert.deepEqual(
        instalados(e).map(({ nombre, programa, ventana, args }) => [nombre, programa, ventana, args("/a.ts", 7)]),
        [
            ["Neovim", "nvim", false, ["+7", "/a.ts"]],
            ["Helix", "hx", false, ["/a.ts:7"]],
            ["VS Code", "code", true, ["--goto", "/a.ts:7"]],
            ["Zed", "zeditor", true, ["/a.ts:7"]],
        ],
    );
});

test("reconoce LazyVim", OPCIONES, (t) => {
    const { equipo: e, escribir } = equipo(t, ["nvim"]);
    escribir(".config/nvim/lazyvim.json");
    assert.equal(instalados(e)[0]!.nombre, "LazyVim");
});

test("el del sistema: el de Pi, VISUAL, EDITOR o el primero instalado", OPCIONES, (t) => {
    const { equipo: e } = equipo(t, ["nano"], { VISUAL: "code --wait", EDITOR: "/usr/bin/vim" });
    assert.equal(delSistema(e, "hx")!.nombre, "Helix");
    assert.deepEqual([delSistema(e)!.nombre, delSistema(e)!.ventana], ["VS Code", true]);
    const { VISUAL: _v, ...sinVisual } = e.entorno as NodeJS.ProcessEnv;
    assert.equal(delSistema({ ...e, entorno: sinVisual })!.programa, "/usr/bin/vim");
    const { EDITOR: _e, ...nada } = sinVisual;
    assert.equal(delSistema({ ...e, entorno: nada })!.nombre, "nano");
    assert.equal(delSistema({ ...e, entorno: { PATH: "" } }), undefined);
    // De uno desconocido no se inventa cómo decirle la línea.
    assert.deepEqual(delSistema(e, "raro -x")!.args("/a.ts", 7), ["-x", "/a.ts"]);
});

test("con el lanzador de Omarchy, el editor elegido ahí", OPCIONES, (t) => {
    const { equipo: e, escribir } = equipo(t, ["nvim"], { EDITOR: "omarchy-launch-editor --inline" });
    assert.deepEqual(delSistema(e)!.args("/a.ts", 7), ["--inline", "/a.ts"]);
    escribir(".local/state/omarchy/defaults/editor", "nvim\n");
    assert.deepEqual(delSistema(e)!.args("/a.ts", 7), ["+7", "/a.ts"]);
});

test("la elección se guarda sin tocar los demás ajustes, y lo inválido no cuenta", (t) => {
    const { equipo: e, escribir } = equipo(t, []);
    const ruta = join(e.casa, "qode.json");
    assert.deepEqual(leerEditorPropio(ruta), { siempre: false });
    escribir("qode.json", '{"language":"es","editor":7}');
    assert.deepEqual(leerEditorPropio(ruta), { siempre: false });
    guardarEditorPropio({ id: "nvim", siempre: true }, ruta);
    assert.deepEqual(leerEditorPropio(ruta), { id: "nvim", siempre: true });
    guardarEditorPropio({ siempre: false }, ruta);
    assert.deepEqual(leerEditorPropio(ruta), { siempre: false });
});

test("ctrl+g escribe en el elegido, y sin él en el de Pi", OPCIONES, (t) => {
    const { equipo: e } = equipo(t, ["nvim", "code", "emacs"]);
    const comando = (id?: string) => {
        escribirEnElElegido(() => e, () => ({ ...(id && { id }), siempre: false }));
        return SettingsManager.inMemory({ externalEditor: "el-de-pi" }).getExternalEditorCommand();
    };
    assert.equal(comando("nvim"), "nvim");
    // Pi lee el mensaje cuando acaba el comando.
    assert.equal(comando("code"), "code --wait");
    assert.equal(comando("emacs"), "emacs -nw");
    assert.equal(comando(), "el-de-pi");
    assert.equal(comando("helix"), "el-de-pi");
});
