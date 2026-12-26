import assert from "node:assert/strict";
import { test } from "node:test";
import { CombinedAutocompleteProvider } from "@earendil-works/pi-tui";
import { filterCommands, readCommands } from "../../src/extensions/commands/catalog.ts";
import type { Origin } from "../../src/extensions/commands/catalog.ts";

const provider = new CombinedAutocompleteProvider(
    [
        { name: "quit", description: "Quit" },
        { name: "new", description: "Start a new session" },
        { name: "model", description: "Select model" },
        { name: "futuro", description: "De otra versión de Pi" },
        { name: "skill:revisar", description: "Primera\n  línea \x1b[31m" },
        { name: "mia" },
    ],
    "/",
);
const ORIGINS = new Map<string, Origin>([
    ["skill:revisar", "skill"],
    ["mia", "extension"],
]);

test("agrupa y ordena todos los comandos, en una línea y sin secuencias", async () => {
    assert.deepEqual(await readCommands(provider, ORIGINS), [
        { name: "model", group: "Suggested", title: "Switch model", detail: "/model", action: "app.model.select" },
        { name: "new", group: "Suggested", title: "New session", detail: "/new", action: "app.session.new" },
        { name: "quit", group: "System", title: "Exit the app", detail: "/quit", action: "app.exit" },
        { name: "futuro", group: "Other", title: "/futuro", detail: "De otra versión de Pi" },
        { name: "mia", group: "Extensions", title: "/mia", detail: "" },
        { name: "skill:revisar", group: "Skills", title: "revisar", detail: "Primera línea \\u001b[31m" },
    ]);
});

test("busca por título y por comando, con o sin barra", async () => {
    const commands = await readCommands(provider, ORIGINS);
    const names = (search: string) =>
        filterCommands(commands, search).map(({ name }) => name);
    assert.equal(names("").length, 6);
    assert.equal(names("/model")[0], "model");
    assert.equal(names("exit")[0], "quit");
    assert.equal(names("quit")[0], "quit");
    assert.deepEqual(names("revisar"), ["skill:revisar"]);
    assert.deepEqual(names("zzz"), []);
});
