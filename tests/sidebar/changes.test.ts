import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, visibleWidth } from "@earendil-works/pi-tui";
import { editedByAi } from "../../src/shared/edits.ts";
import { changeList, collect } from "../../src/extensions/sidebar/changes.ts";
import { INNER } from "../../src/extensions/sidebar/box.ts";
import { drawList } from "../../src/extensions/sidebar/list.ts";

const theme = {
    fg: (_c: string, text: string) => text,
    bg: (_c: string, text: string) => text,
    strikethrough: (text: string) => `\x1b[9m${text}\x1b[29m`,
} as any;

let ids = 0;
function call(name: string, path: unknown, isError: boolean | null = false): SessionEntry[] {
    const id = `t${ids++}`;
    const messages: object[] = [{ role: "assistant", content: [{ type: "toolCall", id, name, arguments: { path } }] }];
    if (isError !== null) {
        messages.push({ role: "toolResult", toolCallId: id, isError, content: [] });
    }
    return messages.map((message) => ({ type: "message", message })) as unknown as SessionEntry[];
}

function folder(t: TestContext) {
    const path = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(path, { recursive: true, force: true }));
    return path;
}

test("los del agente: solo edit y write que acabaron bien, sin repetir y el último primero", (t) => {
    const dir = folder(t);
    const entries = [
        ...call("write", "a.ts"),
        ...call("edit", join(dir, "b.ts")),
        ...call("edit", "./a.ts"),
        ...call("edit", "fallo.ts", true),
        ...call("edit", "a-medias.ts", null),
        ...call("read", "leido.ts"),
        ...call("write", 7),
        ...call("write", "file://%zz"),
    ];
    assert.deepEqual(editedByAi(entries, dir), [join(dir, "a.ts"), join(dir, "b.ts")]);
});

test("solo lo que hay sin confirmar, con los del agente marcados, también a través de un enlace", (t) => {
    const dir = folder(t);
    mkdirSync(join(dir, "real"));
    symlinkSync(join(dir, "real"), join(dir, "enlace"));
    ["a.ts", "ya.ts", "otro.ts"].forEach((name, i) => {
        writeFileSync(join(dir, "real", name), "");
        utimesSync(join(dir, "real", name), i + 1, i + 1);
    });
    const project = join(dir, "enlace");
    const theirItems = editedByAi(["a.ts", "ya.ts", "creado-y-borrado.ts"].flatMap((r) => call("write", r)), project);
    const change = (path: string) => ({ path, kind: "modified", more: 1, less: 0 }) as const;
    const changes = { root: join(dir, "real"), base: "x", files: [change("a.ts"), change("borrado.ts"), change("otro.ts")] };
    assert.deepEqual(
        collect(theirItems, changes, project).map(({ visible, byAi, change }) => [visible, byAi, !!change]),
        [["otro.ts", false, true], ["a.ts", true, true], ["borrado.ts", false, true]],
    );
    // Sin git quedan los del agente.
    assert.deepEqual(collect(theirItems, undefined, project).map(({ visible }) => visible), ["ya.ts", "a.ts"]);
    // Con todo confirmado no queda ninguno.
    assert.deepEqual(collect(theirItems, { ...changes, files: [] }, project), []);
    // Los de fuera del proyecto llevan la ruta entera.
    const outside = join(dir, "fuera.ts");
    writeFileSync(outside, "");
    assert.equal(collect([outside], undefined, project)[0]!.visible, outside);
});

test("ninguna fila se sale, y las rutas no pueden pintar en la pantalla", () => {
    const seen = (path: string, more: number) => ({
        path, visible: path, byAi: true, change: { path, kind: "deleted", more, less: 12345 } as const,
    });
    const list = changeList([seen("src/" + "carpeta/".repeat(9) + "a.ts", 99999), seen("\x1b[2J日.ts", 0)], theme);
    for (const { line } of list.half) {
        assert.equal(visibleWidth(line), INNER);
        assert.ok(!line.includes("\x1b[2J"));
    }
    assert.match(stripTerminalSequences(list.half[0]!.line), /^✦ ….*a\.ts +\+99999 -12345$/);
    assert.match(list.down[0]!.line, /ctrl\+r/i);
});

test("solo enseña los 5 primeros, con el total de todos", () => {
    const files = Array.from({ length: 12 }, (_, i) => ({
        path: `/p/${i}.ts`, visible: `${i}.ts`, byAi: false,
        change: { path: `${i}.ts`, kind: "modified", more: 1, less: 0 } as const,
    }));
    const list = changeList(files, theme);
    assert.deepEqual(list.half.map(({ id }) => id), [0, 1, 2, 3, 4].map((i) => `/p/${i}.ts`));
    assert.match(list.down[0]!.line, /\+12$/);
});

test("sin archivos lo dice, y no hay nada que elegir", () => {
    assert.deepEqual(drawList(changeList([], theme), 5, undefined, theme), {
        lines: ["No changes yet"], ids: [],
    });
});
