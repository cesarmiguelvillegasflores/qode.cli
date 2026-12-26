import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { silencePiCommand, resumeCommand } from "../../src/extensions/farewell/resume.ts";
import type { SavedSession } from "../../src/extensions/farewell/resume.ts";

const AGENT = join(homedir(), ".pi", "agent");
const folder = mkdtempSync(join(tmpdir(), "qode-resume-"));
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

test("opens qode with the session's ID", () => {
    assert.equal(resumeCommand(session(), AGENT), "qode --session 0199-id");
});

test("a session from another folder is opened by its path", () => {
    const another = session({ getSessionDir: () => "/other" });
    assert.equal(resumeCommand(another, AGENT), `qode --session ${process.platform === "win32" ? `'${file}'` : file}`);
});

test("adds the own folders, in quotes if needed", () => {
    const agent = resolve("/other/agente");
    const ownOne = session({ getCustomSessionDir: () => "/mis sesiones/d'hoy" });
    assert.equal(
        resumeCommand(ownOne, agent),
        `qode --agent-dir ${process.platform === "win32" ? `'${agent}'` : agent} --session-dir '/mis sesiones/d'\\''hoy' --session 0199-id`,
    );
});

test("without a saved session there is no command", () => {
    assert.equal(resumeCommand(session({ isPersisted: () => false }), AGENT), undefined);
    assert.equal(resumeCommand(session({ getSessionFile: () => undefined }), AGENT), undefined);
    const deletedOne = session({ getSessionFile: () => join(folder, "missing.jsonl") });
    assert.equal(resumeCommand(deletedOne, AGENT), undefined);
});

test("pi stops seeing the session as saved, and does not print its command", () => {
    const first = session();
    silencePiCommand(first);
    assert.equal(first.isPersisted(), false);
});
