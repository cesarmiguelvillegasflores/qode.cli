import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { inicio } from "../../src/extensiones/inicio/index.ts";
import { PET } from "../../src/extensiones/inicio/pet.ts";

function abrir(mode: string) {
    const manejadores = new Map<string, Function>();
    let cabecera: { render(ancho: number): string[] } | undefined;
    const terminal = { rows: 50 };

    inicio("1.2.3")({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        ui: {
            setHeader: (crear: Function) => {
                cabecera = crear(
                    { requestRender() {}, terminal },
                    { fg: (_color: string, texto: string) => texto },
                );
            },
        },
    };

    return {
        emitir: (evento: string) => manejadores.get(evento)?.({}, ctx),
        lineas: () => cabecera?.render(100),
        terminal,
    };
}

test("deja libre la primera fila para la barra superior", () => {
    const { emitir, lineas } = abrir("tui");
    emitir("session_start");
    assert.equal(lineas()?.[0], "");
    assert.match(lineas()?.join("\n") ?? "", /v1\.2\.3/);
});

test("se adapta al alto de la terminal", () => {
    const { emitir, lineas, terminal } = abrir("tui");
    emitir("session_start");
    assert.ok(lineas()?.some((l) => l.includes(PET[1]!)));
    // Nunca empuja el editor de Pi fuera de la vista: debajo quedan su línea
    // vacía, el editor y el pie.
    for (let filas = 1; filas <= 60; filas++) {
        terminal.rows = filas;
        assert.ok((lineas()?.length ?? 0) <= Math.max(2, filas - 5), `${filas} filas`);
    }
});

test("no hace nada fuera de la interfaz", () => {
    for (const modo of ["rpc", "json", "print"]) {
        const { emitir, lineas } = abrir(modo);
        emitir("session_start");
        assert.equal(lineas(), undefined);
    }
});
