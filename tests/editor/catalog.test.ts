import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { saveOwnEditor, readOwnEditor } from "../../src/shared/ownEditor.ts";
import { writeInChosen } from "../../src/extensions/editor/message.ts";
import { fromSystem, installedOnes } from "../../src/extensions/editor/catalog.ts";

const OPTIONS = { skip: process.platform === "win32" };

// A machine with those programs in its PATH.
function machine(t: TestContext, programs: string[], environment: NodeJS.ProcessEnv = {}) {
    const home = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(home, { recursive: true, force: true }));
    const write = (path: string, text = "") => {
        mkdirSync(dirname(join(home, path)), { recursive: true });
        writeFileSync(join(home, path), text, { mode: 0o755 });
    };
    programs.forEach((program) => write(`bin/${program}`));
    return { write, machine: { home, windows: false, environment: { PATH: `/missing:${join(home, "bin")}`, ...environment } } };
}

test("finds the installed ones and knows how to open each at its line", OPTIONS, (t) => {
    const { machine: e } = machine(t, ["zeditor", "nvim", "hx", "code"]);
    assert.deepEqual(
        installedOnes(e).map(({ name, program, windowInfo, args }) => [name, program, windowInfo, args("/a.ts", 7)]),
        [
            ["Neovim", "nvim", false, ["+7", "/a.ts"]],
            ["Helix", "hx", false, ["/a.ts:7"]],
            ["VS Code", "code", true, ["--goto", "/a.ts:7"]],
            ["Zed", "zeditor", true, ["/a.ts:7"]],
        ],
    );
});

test("recognizes LazyVim", OPTIONS, (t) => {
    const { machine: e, write } = machine(t, ["nvim"]);
    write(".config/nvim/lazyvim.json");
    assert.equal(installedOnes(e)[0]!.name, "LazyVim");
});

test("the system's: pi's, VISUAL, EDITOR or the first installed", OPTIONS, (t) => {
    const { machine: e } = machine(t, ["nano"], { VISUAL: "code --wait", EDITOR: "/usr/bin/vim" });
    assert.equal(fromSystem(e, "hx")!.name, "Helix");
    assert.deepEqual([fromSystem(e)!.name, fromSystem(e)!.windowInfo], ["VS Code", true]);
    const { VISUAL: _v, ...noVisual } = e.environment as NodeJS.ProcessEnv;
    assert.equal(fromSystem({ ...e, environment: noVisual })!.program, "/usr/bin/vim");
    const { EDITOR: _e, ...nothing } = noVisual;
    assert.equal(fromSystem({ ...e, environment: nothing })!.name, "nano");
    assert.equal(fromSystem({ ...e, environment: { PATH: "" } }), undefined);
    // For an unknown one, how to tell it the line is not made up.
    assert.deepEqual(fromSystem(e, "odd -x")!.args("/a.ts", 7), ["-x", "/a.ts"]);
});

test("with Omarchy's launcher, the editor chosen there", OPTIONS, (t) => {
    const { machine: e, write } = machine(t, ["nvim"], { EDITOR: "omarchy-launch-editor --inline" });
    assert.deepEqual(fromSystem(e)!.args("/a.ts", 7), ["--inline", "/a.ts"]);
    write(".local/state/omarchy/defaults/editor", "nvim\n");
    assert.deepEqual(fromSystem(e)!.args("/a.ts", 7), ["+7", "/a.ts"]);
});

test("the choice is saved without touching the other settings, and what is invalid does not count", (t) => {
    const { machine: e, write } = machine(t, []);
    const path = join(e.home, "qode.json");
    assert.deepEqual(readOwnEditor(path), { always: false });
    write("qode.json", '{"language":"es","editor":7}');
    assert.deepEqual(readOwnEditor(path), { always: false });
    saveOwnEditor({ id: "nvim", always: true }, path);
    assert.deepEqual(readOwnEditor(path), { id: "nvim", always: true });
    saveOwnEditor({ always: false }, path);
    assert.deepEqual(readOwnEditor(path), { always: false });
});

test("ctrl+g writes in the chosen one, and without it in pi's", OPTIONS, (t) => {
    const { machine: e } = machine(t, ["nvim", "code", "emacs"]);
    const command = (id?: string) => {
        writeInChosen(() => e, () => ({ ...(id && { id }), always: false }));
        return SettingsManager.inMemory({ externalEditor: "el-de-pi" }).getExternalEditorCommand();
    };
    assert.equal(command("nvim"), "nvim");
    // Pi reads the message when the command ends.
    assert.equal(command("code"), "code --wait");
    assert.equal(command("emacs"), "emacs -nw");
    assert.equal(command(), "el-de-pi");
    assert.equal(command("helix"), "el-de-pi");
});
