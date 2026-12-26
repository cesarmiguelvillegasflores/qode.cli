import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { callarComandoDePi, comandoParaRetomar } from "../../src/extensiones/despedida/retomar.ts";
import type { SesionGuardada } from "../../src/extensiones/despedida/retomar.ts";

const AGENTE = join(homedir(), ".pi", "agent");
const carpeta = mkdtempSync(join(tmpdir(), "qode-retomar-"));
const archivo = join(carpeta, "sesion.jsonl");
writeFileSync(archivo, "");
after(() => rmSync(carpeta, { recursive: true }));

const sesion = (cambios: Partial<SesionGuardada> = {}): SesionGuardada => ({
    isPersisted: () => true,
    getSessionFile: () => archivo,
    getSessionId: () => "0199-id",
    getSessionDir: () => carpeta,
    getCustomSessionDir: () => undefined,
    ...cambios,
});

test("abre qode con el ID de la sesión", () => {
    assert.equal(comandoParaRetomar(sesion(), AGENTE), "qode --session 0199-id");
});

test("una sesión de otra carpeta se abre por su ruta", () => {
    const otra = sesion({ getSessionDir: () => "/otra" });
    assert.equal(comandoParaRetomar(otra, AGENTE), `qode --session ${process.platform === "win32" ? `'${archivo}'` : archivo}`);
});

test("añade las carpetas propias, entre comillas si hace falta", () => {
    const agente = resolve("/otro/agente");
    const propia = sesion({ getCustomSessionDir: () => "/mis sesiones/d'hoy" });
    assert.equal(
        comandoParaRetomar(propia, agente),
        `qode --agent-dir ${process.platform === "win32" ? `'${agente}'` : agente} --session-dir '/mis sesiones/d'\\''hoy' --session 0199-id`,
    );
});

test("sin una sesión guardada no hay comando", () => {
    assert.equal(comandoParaRetomar(sesion({ isPersisted: () => false }), AGENTE), undefined);
    assert.equal(comandoParaRetomar(sesion({ getSessionFile: () => undefined }), AGENTE), undefined);
    const borrada = sesion({ getSessionFile: () => join(carpeta, "no-existe.jsonl") });
    assert.equal(comandoParaRetomar(borrada, AGENTE), undefined);
});

test("Pi deja de ver la sesión como guardada, y no imprime su comando", () => {
    const una = sesion();
    callarComandoDePi(una);
    assert.equal(una.isPersisted(), false);
});
