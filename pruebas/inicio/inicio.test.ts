import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Container, Spacer } from "@earendil-works/pi-tui";
import type { Component } from "@earendil-works/pi-tui";
import { inicio } from "../../src/extensiones/inicio/index.ts";
import { PET } from "../../src/comun/pet.ts";
import { EVENTO_CHAT } from "../../src/comun/zonas.ts";

function abrir(mode: string) {
    const manejadores = new Map<string, Function>();
    let cabecera: Component | undefined;
    const terminal = { rows: 50 };
    const children: unknown[] = [];
    const avisos: any[] = [];
    const oyentes = new Map<string, Function>();
    let redibujados = 0;

    inicio("1.2.3")({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        exec: async () => ({ code: 0, stdout: "rama-de-prueba\n" }),
        getActiveTools: () => ["read", "bash", "edit"],
        events: {
            emit: (_evento: string, datos: unknown) => avisos.push(datos),
            on: (evento: string, funcion: Function) => oyentes.set(evento, funcion),
        },
    } as unknown as ExtensionAPI);

    const ctx = {
        mode,
        cwd: "/proyectos/qode",
        ui: {
            setHeader: (crear: Function) => {
                cabecera = crear(
                    { requestRender: () => redibujados++, terminal, children },
                    { fg: (_color: string, texto: string) => texto },
                );
            },
        },
    };

    return {
        emitir: (evento: string) => manejadores.get(evento)?.({}, ctx),
        lineas: () => cabecera?.render(100),
        cabecera: () => cabecera as Component,
        terminal,
        children,
        avisos,
        chat: (estado: string) => oyentes.get(EVENTO_CHAT)?.({ estado }),
        redibujados: () => redibujados,
    };
}

test("deja libre la primera fila para la barra superior", () => {
    const { emitir, lineas } = abrir("tui");
    emitir("session_start");
    assert.equal(lineas()?.[0], "");
    assert.match(lineas()?.join("\n") ?? "", /v1\.2\.3/);
});

test("resume la versión, la carpeta, la rama y las herramientas", async () => {
    const { emitir, lineas, redibujados } = abrir("tui");
    emitir("session_start");
    assert.match(lineas()!.join("\n"), /GIT +—/);
    // La rama se lee sin esperar y redibuja al llegar.
    await new Promise((listo) => setImmediate(listo));
    assert.equal(redibujados(), 1);
    const texto = lineas()!.join("\n");
    for (const fila of [/VERSION +v1\.2\.3/, /PATH +\/proyectos\/qode/, /GIT +rama-de-prueba/, /TOOLS +3 active/]) {
        assert.match(texto, fila);
    }
});

test("se adapta al alto de la terminal", () => {
    const { emitir, lineas, terminal, chat } = abrir("tui");
    emitir("session_start");
    chat("bienvenida");
    assert.ok(lineas()?.some((l) => l.includes(PET[1]!)));
    // Nunca empuja el editor de Pi fuera de la vista: debajo quedan su línea
    // vacía, el editor y el pie.
    for (let filas = 1; filas <= 60; filas++) {
        terminal.rows = filas;
        assert.ok((lineas()?.length ?? 0) <= Math.max(2, filas - 5), `${filas} filas`);
    }
});

test("avisa a la guía dónde están la mascota y los atajos", () => {
    const { emitir, lineas, avisos, chat } = abrir("tui");
    emitir("session_start");
    chat("bienvenida");
    const dibujo = lineas()!;
    lineas();
    assert.equal(avisos.length, 1);
    const { origen, zonas } = avisos[0];
    assert.equal(origen, "inicio");
    const zona = (id: string) => zonas.find((z: any) => z.id === id);

    const mascota = zona("mascota");
    PET.forEach((linea, i) =>
        assert.equal(dibujo[mascota.fila + i]?.slice(mascota.col, mascota.col + mascota.ancho), linea),
    );
    // Fuera de Pi algunas teclas no están configuradas y su atajo no se ve.
    const atajos = zonas.filter((z: any) => z.id.startsWith("atajo:"));
    assert.ok(atajos.some((z: any) => z.id === "atajo:commands"));
    for (const { id, fila, col, ancho } of atajos) {
        assert.match(dibujo[fila]!.slice(col, col + ancho), new RegExp(`^\\S.* ${id.slice(6)}$`));
    }
});

test("en la bienvenida está null con la invitación; al abrir el chat se va sin mover la tarjeta", () => {
    const { emitir, lineas, chat, redibujados } = abrir("tui");
    chat("bienvenida");
    emitir("session_start");
    const contiene = (texto: string) => lineas()!.some((l) => l.includes(texto));
    const fila = (texto: string) => lineas()!.findIndex((l) => l.includes(texto));
    assert.ok(contiene(PET[1]!));
    assert.ok(contiene("Press Enter to start creating"));
    const antes = fila("VERSION");
    chat("abriendo");
    assert.ok(redibujados() > 0);
    assert.ok(!contiene(PET[1]!));
    assert.ok(!contiene("Press Enter"));
    chat("abierto");
    assert.ok(!contiene(PET[1]!));
    assert.equal(fila("VERSION"), antes);
});

test("las zonas cuentan lo que Pi pone encima de la cabecera", () => {
    const { emitir, lineas, avisos, children, cabecera } = abrir("tui");
    emitir("session_start");
    lineas();
    const documento = new Container();
    const encima = new Container();
    encima.addChild(new Spacer(1));
    encima.addChild(cabecera());
    documento.addChild(encima);
    children.push(documento);
    lineas();
    const fila = (aviso: any) => aviso.zonas.find((z: any) => z.id === "mascota").fila;
    assert.equal(fila(avisos[1]), fila(avisos[0]) + 1);
});

test("no hace nada fuera de la interfaz", () => {
    for (const modo of ["rpc", "json", "print"]) {
        const { emitir, lineas } = abrir(modo);
        emitir("session_start");
        assert.equal(lineas(), undefined);
    }
});
