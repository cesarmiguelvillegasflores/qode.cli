import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LANGUAGES, setLanguage } from "../../src/shared/language.ts";
import { drawLine } from "../../src/extensions/topbar/line.ts";
import { texts as barTexts } from "../../src/extensions/topbar/texts.ts";
import { drawBalloon } from "../../src/shared/null/balloon.ts";
import { STEPS } from "../../src/extensions/welcome/steps.ts";
import { texts as welcomeTexts } from "../../src/extensions/welcome/texts.ts";
import { start } from "../../src/extensions/startup/index.ts";
import { permissions } from "../../src/extensions/permissions/index.ts";
import { texts as permissionTexts } from "../../src/extensions/permissions/texts.ts";

// Lo que podría romperse en las demás extensiones al salir del inglés.
beforeEach(() => setLanguage("es"));
afterEach(() => setLanguage("en"));

const plain = (_color: unknown, text: string) => text;

test("los permisos en español: una vez, sesión, bloquear y Esc", async () => {
    const { once, session, block, alwaysHere } = permissionTexts();
    let handlerFn: Function = () => {};
    let reply: string | undefined;
    let questions = 0;
    // Que no lea los permisos de quien ejecuta las pruebas.
    process.env["PI_CODING_AGENT_DIR"] = join(tmpdir(), "qode-sin-permisos");
    permissions({
        on: (e: string, f: Function) => e === "tool_call" && (handlerFn = f),
        registerFlag() {},
        registerCommand() {},
        events: { emit() {}, on() {} },
    } as unknown as ExtensionAPI);
    const callIt = async (given: string | undefined) => {
        reply = given;
        const r = await handlerFn({ toolName: "bash", input: { command: "npm test > x" } }, {
            cwd: process.cwd(),
            hasUI: true,
            ui: {
                select: async (_title: string, options: string[]) => {
                    questions++;
                    assert.deepEqual(options, [once, session, alwaysHere("npm test > x"), block]);
                    return reply;
                },
            },
        });
        return r?.block !== true;
    };
    assert.equal(await callIt(undefined), false);
    assert.equal(await callIt(block), false);
    assert.equal(await callIt(once), true);
    assert.equal(await callIt(undefined), false);
    assert.equal(await callIt(session), true);
    // Con permiso de sesión ya no pregunta.
    assert.equal(await callIt(undefined), true);
    assert.equal(questions, 5);
});

test("las opciones de un permiso son distintas entre sí en cada idioma", () => {
    for (const language of LANGUAGES) {
        setLanguage(language);
        const { once, session, block } = permissionTexts();
        assert.equal(new Set([once, session, block]).size, 3, language);
    }
});

test("la bienvenida encuentra los atajos del inicio aunque cambie su texto", () => {
    const notices: any[] = [];
    let header: any;
    start("1.0.0")({
        on: (_e: string, f: Function) =>
            f({}, {
                mode: "tui",
                cwd: "/proyecto",
                ui: {
                    setHeader: (create: Function) =>
                        (header = create({ terminal: { rows: 50 }, children: [], requestRender() {} }, { fg: plain })),
                },
            }),
        exec: async () => ({ code: 1, stdout: "" }),
        getActiveTools: () => [],
        events: { on() {}, emit: (_e: string, data: unknown) => notices.push(data) },
    } as unknown as ExtensionAPI);
    header.render(120);
    const zones = new Set(STEPS.map(({ zone }) => zone));
    const shortcuts = notices[0].zones.filter((z: any) => z.id.startsWith("shortcut:"));
    assert.ok(shortcuts.length > 0);
    for (const { id } of shortcuts) {
        assert.ok(zones.has(id), id);
    }
});

test("el globo muestra las teclas en cada idioma y nunca se sale", () => {
    for (const language of LANGUAGES) {
        setLanguage(language);
        const { steps, help, finalHelp } = welcomeTexts();
        STEPS.forEach(({ text }, i) => {
            const footer = { help: i + 1 === STEPS.length ? finalHelp : help, counter: `${i + 1}/${STEPS.length}` };
            const balloon = drawBalloon(steps[text], footer, 90, plain).join("\n");
            assert.ok(balloon.includes(i + 1 === STEPS.length ? finalHelp : help), language);
            for (let columnCount = 1; columnCount <= 90; columnCount++) {
                for (const line of drawBalloon(steps[text], footer, columnCount, plain)) {
                    assert.ok(visibleWidth(line) <= columnCount, `${language} ${columnCount}`);
                }
            }
        });
    }
});

test("la barra dice en español que no hay modelo", () => {
    assert.ok(drawLine({ folder: "~" }, 80, plain).includes(barTexts().noModel));
});
