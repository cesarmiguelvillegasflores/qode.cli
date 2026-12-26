import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Spacer } from "@earendil-works/pi-tui";
import type { Component } from "@earendil-works/pi-tui";
import { start } from "../../src/extensions/startup/index.ts";
import { PET } from "../../src/shared/pet.ts";
import { CHAT_EVENT } from "../../src/shared/zones.ts";

function open(mode: string) {
    const handlers = new Map<string, Function>();
    let header: Component | undefined;
    const terminal = { rows: 50 };
    const children: unknown[] = [];
    const notices: any[] = [];
    const subscribers = new Map<string, Function>();
    let redrawn = 0;

    start("1.2.3")({
        on: (event: string, fn: Function) => handlers.set(event, fn),
        exec: async () => ({ code: 0, stdout: "rama-de-prueba\n" }),
        getActiveTools: () => ["read", "bash", "edit"],
        events: {
            emit: (_event: string, data: unknown) => notices.push(data),
            on: (event: string, fn: Function) => subscribers.set(event, fn),
        },
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        cwd: "/proyectos/qode",
        ui: {
            setHeader: (create: Function) => {
                header = create(
                    { requestRender: () => redrawn++, terminal, children },
                    { fg: (_color: string, text: string) => text },
                );
            },
        },
    };

    return {
        emitNotice: (event: string) => handlers.get(event)?.({}, ctx),
        lines: () => header?.render(100),
        header: () => header as Component,
        terminal,
        children,
        notices,
        chat: (status: string) => subscribers.get(CHAT_EVENT)?.({ status }),
        redrawn: () => redrawn,
    };
}

test("deja libre la primera fila para la barra superior", () => {
    const { emitNotice, lines } = open("tui");
    emitNotice("session_start");
    assert.equal(lines()?.[0], "");
    assert.match(lines()?.join("\n") ?? "", /v1\.2\.3/);
});

test("resume la versión, la carpeta, la rama y las herramientas", async () => {
    const { emitNotice, lines, redrawn } = open("tui");
    emitNotice("session_start");
    assert.match(lines()!.join("\n"), /GIT +—/);
    // La rama se lee sin esperar y redibuja al llegar.
    await new Promise((ready) => setImmediate(ready));
    assert.equal(redrawn(), 1);
    const text = lines()!.join("\n");
    for (const row of [/VERSION +v1\.2\.3/, /PATH +\/proyectos\/qode/, /GIT +rama-de-prueba/, /TOOLS +3 active/]) {
        assert.match(text, row);
    }
});

test("se adapta al alto de la terminal", () => {
    const { emitNotice, lines, terminal, chat } = open("tui");
    emitNotice("session_start");
    chat("cover");
    assert.ok(lines()?.some((l) => l.includes(PET[1]!)));
    // Nunca empuja el editor de Pi fuera de la vista: debajo quedan su línea
    // vacía, el editor y el pie.
    for (let rows = 1; rows <= 60; rows++) {
        terminal.rows = rows;
        assert.ok((lines()?.length ?? 0) <= Math.max(2, rows - 5), `${rows} filas`);
    }
});

test("avisa a la bienvenida dónde están la mascota y los atajos", () => {
    const { emitNotice, lines, notices, chat } = open("tui");
    emitNotice("session_start");
    chat("cover");
    const drawing = lines()!;
    lines();
    assert.equal(notices.length, 1);
    const { origin, zones } = notices[0];
    assert.equal(origin, "start");
    const zone = (id: string) => zones.find((z: any) => z.id === id);

    const mascot = zone("mascot");
    PET.forEach((line, i) =>
        assert.equal(drawing[mascot.row + i]?.slice(mascot.col, mascot.col + mascot.width), line),
    );
    // Fuera de Pi algunas teclas no están configuradas y su atajo no se ve.
    const shortcuts = zones.filter((z: any) => z.id.startsWith("shortcut:"));
    assert.ok(shortcuts.some((z: any) => z.id === "shortcut:commands"));
    for (const { id, row, col, width } of shortcuts) {
        assert.match(drawing[row]!.slice(col, col + width), new RegExp(`^\\S.* ${id.slice("shortcut:".length)}$`));
    }
});

test("en la portada está null con la invitación; al abrir el chat se va sin mover la tarjeta", () => {
    const { emitNotice, lines, chat, redrawn } = open("tui");
    chat("cover");
    emitNotice("session_start");
    const contains = (text: string) => lines()!.some((l) => l.includes(text));
    const row = (text: string) => lines()!.findIndex((l) => l.includes(text));
    assert.ok(contains(PET[1]!));
    assert.ok(contains("Press Enter to start creating"));
    const before = row("VERSION");
    chat("opening");
    assert.ok(redrawn() > 0);
    assert.ok(!contains(PET[1]!));
    assert.ok(!contains("Press Enter"));
    chat("open");
    assert.ok(!contains(PET[1]!));
    assert.equal(row("VERSION"), before);
});

test("las zonas cuentan lo que Pi pone encima de la cabecera", () => {
    const { emitNotice, lines, notices, children, header } = open("tui");
    emitNotice("session_start");
    lines();
    const document = new Container();
    const above = new Container();
    above.addChild(new Spacer(1));
    above.addChild(header());
    document.addChild(above);
    children.push(document);
    lines();
    const row = (notice: any) => notice.zones.find((z: any) => z.id === "mascot").row;
    assert.equal(row(notices[1]), row(notices[0]) + 1);
});

test("no hace nada fuera de la interfaz", () => {
    for (const mode of ["rpc", "json", "print"]) {
        const { emitNotice, lines } = open(mode);
        emitNotice("session_start");
        assert.equal(lines(), undefined);
    }
});
