import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { LANGUAGE_EVENT, setLanguage } from "../../src/shared/language.ts";
import { clear } from "../../src/extensions/clear/index.ts";
import { texts } from "../../src/extensions/clear/texts.ts";

function open() {
    const commands = new Map<string, any>();
    const subscribers = new Map<string, Function>();
    clear({
        registerCommand: (name: string, options: unknown) => commands.set(name, options),
        events: { on: (event: string, fn: Function) => subscribers.set(event, fn) },
    } as unknown as ExtensionAPI);
    return { commands, subscribers };
}

test("/clear empieza una sesión nueva y avisa en ella de /resume", async () => {
    const { commands } = open();
    const notices: string[] = [];
    let newOnes = 0;
    await commands.get("clear").handler("", {
        ui: { notify: () => assert.fail("usa el ctx de la sesión anterior") },
        newSession: async (options: any) => {
            newOnes++;
            await options.withSession({ ui: { notify: (text: string) => notices.push(text) } });
            return { cancelled: false };
        },
    });
    assert.equal(newOnes, 1);
    assert.deepEqual(notices, [texts().ready]);
});

test("/clear vuelve a registrarse en el idioma nuevo", () => {
    const { commands, subscribers } = open();
    const english = commands.get("clear").description;
    setLanguage("es");
    try {
        subscribers.get(LANGUAGE_EVENT)!();
        assert.notEqual(commands.get("clear").description, english);
        assert.equal(commands.get("clear").description, texts().description);
    } finally {
        setLanguage("en");
    }
});
