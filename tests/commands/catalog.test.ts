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
        { name: "future", description: "From another Pi version" },
        { name: "skill:review", description: "First\n  line \x1b[31m" },
        { name: "mia" },
    ],
    "/",
);
const ORIGINS = new Map<string, Origin>([
    ["skill:review", "skill"],
    ["mia", "extension"],
]);

test("groups and sorts all the commands, on one line and without sequences", async () => {
    assert.deepEqual(await readCommands(provider, ORIGINS), [
        { name: "model", group: "Suggested", title: "Switch model", detail: "/model", action: "app.model.select" },
        { name: "new", group: "Suggested", title: "New session", detail: "/new", action: "app.session.new" },
        { name: "quit", group: "System", title: "Exit the app", detail: "/quit", action: "app.exit" },
        { name: "future", group: "Other", title: "/future", detail: "From another Pi version" },
        { name: "mia", group: "Extensions", title: "/mia", detail: "" },
        { name: "skill:review", group: "Skills", title: "review", detail: "First line \\u001b[31m" },
    ]);
});

test("searches by title and by command, with or without the slash", async () => {
    const commands = await readCommands(provider, ORIGINS);
    const names = (search: string) =>
        filterCommands(commands, search).map(({ name }) => name);
    assert.equal(names("").length, 6);
    assert.equal(names("/model")[0], "model");
    assert.equal(names("exit")[0], "quit");
    assert.equal(names("quit")[0], "quit");
    assert.deepEqual(names("review"), ["skill:review"]);
    assert.deepEqual(names("zzz"), []);
});
