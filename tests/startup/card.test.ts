import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { LOGO } from "../../src/extensions/startup/logo.ts";
import { PET } from "../../src/shared/pet.ts";
import { drawCard, cardZones } from "../../src/extensions/startup/card.ts";
import type { Data } from "../../src/extensions/startup/card.ts";

const DATA: Data = {
    version: "1.0.0",
    info: [
        { label: "VERSION", value: "v1.0.0" },
        { label: "PATH", value: "~/Projects/qode", trimming: "start" },
        { label: "GIT", value: "dev" },
        { label: "TOOLS", value: "7 active" },
    ],
    shortcuts: [
        { id: "commands", key: "/", action: "commands" },
        { id: "stop", key: "escape", action: "stop" },
        { id: "help", key: "ctrl+h", action: "help" },
        { id: "exit", key: "ctrl+d", action: "exit" },
    ],
};

function draw(width: number, height: number, data = DATA) {
    return drawCard(data, width, height, (_color, text) => text);
}

const contains = (lines: string[], block: string[]) =>
    block.every((line) => lines.some((l) => l.includes(line)));

test("muestra la mascota a la izquierda del logo, sin bordes", () => {
    const lines = draw(120, 40);
    assert.ok(contains(lines, LOGO));
    assert.ok(contains(lines, PET));
    const line = lines.find((l) => l.includes(LOGO[2]!))!;
    const pet = PET.find((p) => p.trim() !== "" && line.includes(p))!;
    assert.ok(line.indexOf(pet) < line.indexOf(LOGO[2]!));
    assert.doesNotMatch(lines.join(""), /[│─╭╮╰╯]/);
});

test("debajo, el resumen en dos columnas alineadas", () => {
    const summary = draw(120, 40).slice(-6, -2).map((l) => l.trim());
    assert.deepEqual(summary, [
        "VERSION  v1.0.0               /        commands",
        "PATH     ~/Projects/qode      escape   stop",
        "GIT      dev                  ctrl+h   help",
        "TOOLS    7 active             ctrl+d   exit",
    ]);
    // Todas las filas empiezan en la misma columna.
    const lines = draw(120, 40).slice(-6, -2);
    assert.equal(new Set(lines.map((l) => l.length - l.trimStart().length)).size, 1);
});

test("pinta cada parte con su papel", () => {
    const usages = new Map<string, string>();
    const info = DATA.info.map((d) => ({ ...d, highlighted: d.label === "VERSION" }));
    drawCard({ ...DATA, info }, 120, 40, (color, text) => {
        usages.set(text.trim(), color);
        return text;
    });
    const expected = { VERSION: "label", "v1.0.0": "datum", dev: "value", escape: "accent", stop: "value" };
    for (const [text, color] of Object.entries(expected)) {
        assert.equal(usages.get(text), color, text);
    }
    assert.equal([...usages].find(([text]) => text.includes(LOGO[2]!.trim()))?.[1], "logo");
});

test("recorta la ruta por el principio para que quepa", () => {
    const path = `~/${"carpeta/".repeat(20)}final`;
    const data = { ...DATA, info: DATA.info.map((d) => (d.label === "PATH" ? { ...d, value: path } : d)) };
    const lines = draw(80, 40, data);
    const row = lines.find((l) => l.includes("PATH"))!;
    assert.ok(visibleWidth(row) <= 80);
    assert.match(row, /PATH {5}…[a-z/]*final {6}escape {3}stop/);
});

test("centra el dibujo y el resumen", () => {
    const lines = draw(120, 40).filter((l) => l.trim() !== "").slice(0, -4);
    const before = Math.min(...lines.map((l) => l.length - l.trimStart().length));
    const after = Math.min(...lines.map((l) => l.length - l.trimEnd().length));
    assert.ok(Math.abs(before - after) <= 1, `${before} frente a ${after}`);
    // El resumen, como bloque: sus filas miden lo mismo con el relleno.
    const summary = cardZones(DATA, 120, 40).find(({ id }) => id === "summary")!;
    assert.ok(Math.abs(summary.col - (120 - summary.col - summary.width)) <= 1);
});

test("centra en vertical lo que dibuja", () => {
    for (const height of [16, 17, 30, 31]) {
        const lines = draw(120, height);
        const up = lines.findIndex((l) => l.trim() !== "");
        // Las dos últimas son el sitio de la invitación.
        const down = height - lines.length;
        assert.ok(up === down || up === down - 1, `alto ${height}: ${up} y ${down}`);
    }
    const title = draw(120, 9);
    assert.equal(title.findIndex((l) => l.trim() !== ""), 4);
});

test("sin sitio muestra solo el nombre", () => {
    // El dibujo, la línea en blanco, las 4 filas del resumen y una línea de
    // aire a cada lado, y las dos de la invitación.
    const height = Math.max(PET.length, LOGO.length) + 9;
    assert.ok(contains(draw(120, height), PET));
    assert.deepEqual(
        draw(120, height - 1).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0"],
    );

    // La mascota, la separación y el logo.
    const width = visibleWidth(PET[0]!) + 4 + visibleWidth(LOGO[0]!);
    assert.ok(contains(draw(width, 40), PET));
    assert.deepEqual(
        draw(width - 1, 40).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0"],
    );
});

test("la invitación va centrada debajo del resumen y también sin sitio para el dibujo", () => {
    const data = { ...DATA, invitation: { before: "Press ", key: "Enter", after: " to start" } };
    const lines = draw(120, 40, data);
    assert.equal(lines.at(-1)!.trim(), "Press Enter to start");
    assert.equal(lines.at(-2), "");
    assert.deepEqual(draw(120, 40).slice(0, -1), lines.slice(0, -1));
    assert.deepEqual(
        draw(40, 10, data).map((l) => l.trim()).filter((l) => l !== ""),
        ["qode.cli v1.0.0", "Press Enter to start"],
    );
});

test("nunca supera el ancho ni el alto", () => {
    const paint = (_color: string, text: string) => `\u001b[31m${text}\u001b[39m`;
    const longOnes = {
        ...DATA,
        version: "10.20.30-beta.40",
        info: DATA.info.map((d) => ({ ...d, value: d.value.repeat(20) })),
    };
    const invitation = { before: "Press ", key: "Enter", after: " to start creating" };
    for (const data of [DATA, longOnes, { ...DATA, invitation }]) {
        for (let width = 1; width <= 140; width++) {
            for (const height of [5, 11, 40]) {
                const lines = drawCard(data, width, height, paint);
                assert.ok(lines.length <= Math.max(height, 1), `${width}×${height}: demasiado alto`);
                assert.ok(Math.max(...lines.map(visibleWidth)) <= width, `${width}×${height}: se sale`);
            }
        }
    }
});

test("las zonas señalan la mascota, el resumen, sus datos y cada atajo en su fila", () => {
    for (const [width, height] of [[120, 40], [80, 20], [200, 19]] as const) {
        const lines = draw(width, height);
        for (const { id, row, col, width: measure, height: rows } of cardZones(DATA, width, height)) {
            const chunk = lines[row]!.slice(col, col + measure);
            if (id === "mascot") {
                assert.equal(rows, PET.length);
                assert.equal(chunk, PET[0]);
            } else if (id === "logo") {
                // El logo solo, centrado: donde estará durante la bienvenida.
                assert.equal(rows, LOGO.length);
                assert.equal(draw(width, height, { ...DATA, mascot: "logo-only" })[row]!.slice(col, col + measure), LOGO[0]);
            } else if (id === "summary") {
                assert.equal(rows, 4);
                assert.deepEqual(lines.slice(row, row + rows).map((l) => l.slice(col, col + measure).trim()), lines.slice(-6, -2).map((l) => l.trim()));
            } else if (id === "data") {
                // La primera columna: las etiquetas con sus valores.
                assert.equal(rows, DATA.info.length);
                DATA.info.forEach(({ label }, i) => {
                    assert.ok(lines[row + i]!.slice(col, col + measure).startsWith(label));
                });
            } else {
                const i = DATA.shortcuts.findIndex((a) => id === `shortcut:${a.id}`);
                const { key, action } = DATA.shortcuts[i]!;
                assert.match(chunk, new RegExp(`^${key.replace(/[+/]/g, "\\$&")} +${action}$`));
                assert.equal(row, cardZones(DATA, width, height).find((z) => z.id === "shortcut:commands")!.row + i);
            }
        }
    }
    assert.deepEqual(cardZones(DATA, 120, 5), []);
});

test("durante la bienvenida deja el hueco de la mascota o centra el logo solo", () => {
    const complete = draw(120, 40);
    const zones = cardZones(DATA, 120, 40);
    const mascot = zones.find(({ id }) => id === "mascot")!;
    const logo = zones.find(({ id }) => id === "logo")!;

    const gap = draw(120, 40, { ...DATA, mascot: "no-mascot" });
    assert.equal(gap.length, complete.length);
    gap.forEach((line, i) => {
        // Lo mismo, con espacios donde estaba la mascota.
        const noMascot = complete[i]!.slice(0, mascot.col) + " ".repeat(mascot.width) + complete[i]!.slice(mascot.col + mascot.width);
        assert.equal(line, i >= mascot.row && i < mascot.row + mascot.height ? noMascot : complete[i]);
    });
    assert.doesNotMatch(gap.join("\n"), /▛/);

    const only = draw(120, 40, { ...DATA, mascot: "logo-only" });
    assert.equal(only.length, complete.length);
    assert.equal(only.at(-3), complete.at(-3));
    LOGO.forEach((line, i) => assert.equal(only[logo.row + i]!.slice(logo.col, logo.col + logo.width), line));
    assert.ok(Math.abs(logo.col - (120 - logo.col - logo.width)) <= 1, "centrado");
    assert.doesNotMatch(only.join("\n"), /▛/);

    // Las zonas no dependen del estado: la mascota sabe siempre adonde volver.
    for (const status of ["no-mascot", "logo-only"] as const) {
        assert.deepEqual(cardZones({ ...DATA, mascot: status }, 120, 40), zones);
    }
});
