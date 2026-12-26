import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { silencePiCommand, resumeCommand } from "../../src/extensions/farewell/resume.ts";
import type { SavedSession } from "../../src/extensions/farewell/resume.ts";

const AGENT = join(homedir(), ".pi", "agent");
const folder = mkdtempSync(join(tmpdir(), "qode-retomar-"));
const file = join(folder, "sesion.jsonl");
writeFileSync(file, "");
after(() => rmSync(folder, { recursive: true }));

const session = (changes: Partial<SavedSession> = {}): SavedSession => ({
    isPersisted: () => true,
    getSessionFile: () => file,
    getSessionId: () => "0199-id",
    getSessionDir: () => folder,
    getCustomSessionDir: () => undefined,
    ...changes,
});

test("abre qode con el ID de la sesión", () => {
    assert.equal(resumeCommand(session(), AGENT), "qode --session 0199-id");
});

test("una sesión de otra carpeta se abre por su ruta", () => {
    const another = session({ getSessionDir: () => "/otra" });
    assert.equal(resumeCommand(another, AGENT), `qode --session ${process.platform === "win32" ? `'${file}'` : file}`);
});

test("añade las carpetas propias, entre comillas si hace falta", () => {
    const agent = resolve("/otro/agente");
    const ownOne = session({ getCustomSessionDir: () => "/mis sesiones/d'hoy" });
    assert.equal(
        resumeCommand(ownOne, agent),
        `qode --agent-dir ${process.platform === "win32" ? `'${agent}'` : agent} --session-dir '/mis sesiones/d'\\''hoy' --session 0199-id`,
    );
});

test("sin una sesión guardada no hay comando", () => {
    assert.equal(resumeCommand(session({ isPersisted: () => false }), AGENT), undefined);
    assert.equal(resumeCommand(session({ getSessionFile: () => undefined }), AGENT), undefined);
    const deletedOne = session({ getSessionFile: () => join(folder, "no-existe.jsonl") });
    assert.equal(resumeCommand(deletedOne, AGENT), undefined);
});

test("Pi deja de ver la sesión como guardada, y no imprime su comando", () => {
    const first = session();
    silencePiCommand(first);
    assert.equal(first.isPersisted(), false);
});
