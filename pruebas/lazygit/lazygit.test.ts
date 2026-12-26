import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_REPOSITORIO } from "../../src/comun/git.ts";
import { prestarTerminal } from "../../src/comun/terminal.ts";
import { lazygit } from "../../src/extensiones/lazygit/index.ts";
import { ordenPara } from "../../src/extensiones/lazygit/instalar.ts";
import { textos } from "../../src/extensiones/lazygit/textos.ts";

const linux = (distribucion?: string) => ordenPara({ plataforma: "linux", distribucion });

test("el comando para instalarlo es el de cada sistema", () => {
    assert.equal(linux("NAME=Arch\nID=arch\n"), "sudo pacman -S lazygit");
    assert.equal(linux('ID="cachyos"\nID_LIKE="arch"\n'), "sudo pacman -S lazygit");
    assert.equal(linux("ID=fedora\nVARIANT_ID=workstation"), "sudo dnf install lazygit");
    // No lo tienen, o lo tienen viejo.
    for (const otra of [undefined, "", "ID=ubuntu\nID_LIKE=debian", 'ID="rocky"\nID_LIKE="rhel fedora"']) {
        assert.match(linux(otra), /^curl .*install\.sh \| sh$/);
    }
    assert.match(ordenPara({ plataforma: "win32" }), /^winget/);
    assert.match(ordenPara({ plataforma: "darwin", homebrew: true }), /^brew/);
    assert.match(ordenPara({ plataforma: "darwin" }), /^curl/);
});

function preparar({ instalado = true, repo = true, quieto = true, respuesta = undefined as string | undefined } = {}) {
    let handler: any;
    const hecho: string[] = [];
    const preguntas: string[] = [];
    const avisos: string[] = [];
    // Pone en el PATH un lazygit que no hace nada.
    const dir = mkdtempSync(join(tmpdir(), "qode-"));
    writeFileSync(join(dir, "lazygit"), '#!/bin/sh\n: > "$0.abierto"\n');
    chmodSync(join(dir, "lazygit"), 0o755);
    const tui = {
        stop: () => hecho.push("parar"),
        start: () => hecho.push("seguir"),
        requestRender() {},
    };
    lazygit({
        on() {},
        events: { on() {}, emit: (evento: string) => hecho.push(evento) },
        registerCommand: (_n: string, opciones: any) => (handler = opciones.handler),
        exec: async (comando: string) => ({ code: (comando === "git" ? repo : instalado) ? 0 : 1, stdout: "" }),
    } as unknown as ExtensionAPI);
    const abrir = async () => {
        const antes = process.env["PATH"];
        process.env["PATH"] = `${dir}:${antes}`;
        try {
            await handler("", {
                cwd: dir,
                mode: "tui",
                isIdle: () => quieto,
                ui: {
                    notify: (texto: string) => avisos.push(texto),
                    select: async (titulo: string) => (preguntas.push(titulo), respuesta),
                    custom: (f: Function) => void f(tui, {}, {}, () => {}),
                },
            });
            return existsSync(join(dir, "lazygit.abierto"));
        } finally {
            process.env["PATH"] = antes;
            rmSync(dir, { recursive: true, force: true });
        }
    };
    return { abrir, hecho, preguntas, avisos };
}

test("le deja la terminal y al volver se lee git otra vez", { skip: process.platform === "win32" }, async () => {
    const p = preparar();
    assert.equal(await p.abrir(), true);
    assert.deepEqual(p.hecho, ["parar", "seguir", EVENTO_REPOSITORIO]);
    assert.deepEqual([p.preguntas, p.avisos], [[], []]);
});

test("sin lazygit enseña a instalarlo, y sin repositorio lo dice", async () => {
    const sin = preparar({ instalado: false });
    assert.equal(await sin.abrir(), false);
    assert.ok(sin.preguntas[0]!.includes("lazygit isn't installed"));
    assert.deepEqual(sin.hecho, []);
    const fuera = preparar({ repo: false });
    assert.equal(await fuera.abrir(), false);
    assert.match(fuera.avisos[0]!, /git repository/);
});

test("con el agente trabajando pregunta antes", { skip: process.platform === "win32" }, async () => {
    assert.equal(await preparar({ quieto: false }).abrir(), false);
    assert.equal(await preparar({ quieto: false, respuesta: textos().trabajando.si }).abrir(), true);
});

test("si el programa falla, la terminal vuelve a ser de qode", async () => {
    const hecho: string[] = [];
    const tui: any = { stop: () => hecho.push("parar"), start: () => hecho.push("seguir"), requestRender() {} };
    // En Windows lo abre su consola, que solo dice que falló.
    assert.match((await prestarTerminal(tui, { programa: "qode-no-existe", args: [], carpeta: tmpdir() }))!, /ENOENT|^1$/);
    assert.deepEqual(hecho, ["parar", "seguir"]);
});
