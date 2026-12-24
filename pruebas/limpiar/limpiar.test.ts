import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { EVENTO_IDIOMA, ponerIdioma } from "../../src/comun/idioma.ts";
import { limpiar } from "../../src/extensiones/limpiar/index.ts";
import { textos } from "../../src/extensiones/limpiar/textos.ts";

function abrir() {
    const comandos = new Map<string, any>();
    const oyentes = new Map<string, Function>();
    limpiar({
        registerCommand: (nombre: string, opciones: unknown) => comandos.set(nombre, opciones),
        events: { on: (evento: string, funcion: Function) => oyentes.set(evento, funcion) },
    } as unknown as ExtensionAPI);
    return { comandos, oyentes };
}

test("/clear empieza una sesión nueva y avisa en ella de /resume", async () => {
    const { comandos } = abrir();
    const avisos: string[] = [];
    let nuevas = 0;
    await comandos.get("clear").handler("", {
        ui: { notify: () => assert.fail("usa el ctx de la sesión anterior") },
        newSession: async (opciones: any) => {
            nuevas++;
            await opciones.withSession({ ui: { notify: (texto: string) => avisos.push(texto) } });
            return { cancelled: false };
        },
    });
    assert.equal(nuevas, 1);
    assert.deepEqual(avisos, [textos().listo]);
});

test("/clear vuelve a registrarse en el idioma nuevo", () => {
    const { comandos, oyentes } = abrir();
    const ingles = comandos.get("clear").description;
    ponerIdioma("es");
    try {
        oyentes.get(EVENTO_IDIOMA)!();
        assert.notEqual(comandos.get("clear").description, ingles);
        assert.equal(comandos.get("clear").description, textos().descripcion);
    } finally {
        ponerIdioma("en");
    }
});
