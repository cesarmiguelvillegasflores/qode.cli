import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { BUSQUEDA, porActivar, REGLA } from "../../src/extensiones/busqueda/herramientas.ts";
import { busqueda } from "../../src/extensiones/busqueda/index.ts";

const DE_PI = ["read", "bash", "edit", "write"];

test("activa las tres con la selección de Pi", () => {
    assert.deepEqual(porActivar(DE_PI, undefined), BUSQUEDA);
    assert.deepEqual(porActivar([...DE_PI, "grep"], undefined), ["find", "ls"]);
    assert.deepEqual(porActivar([...DE_PI, ...BUSQUEDA], undefined), []);
});

test("un ajuste que solo añade o quita otras no las afecta", () => {
    assert.deepEqual(porActivar([...DE_PI, "codemode"], ["+codemode"]), BUSQUEDA);
});

test("respeta las que quita el ajuste, y cuenta la última entrada", () => {
    assert.deepEqual(porActivar(DE_PI, ["-grep"]), ["find", "ls"]);
    assert.deepEqual(porActivar(DE_PI, ["-grep", "+grep"]), BUSQUEDA);
    assert.deepEqual(porActivar(DE_PI, ["+grep", "-grep"]), ["find", "ls"]);
});

test("respeta una lista completa y la falta de herramientas de Pi", () => {
    assert.deepEqual(porActivar(DE_PI, DE_PI), []);
    assert.deepEqual(porActivar(DE_PI, [...DE_PI, "+ls"]), []);
    assert.deepEqual(porActivar([], undefined), []);
    assert.deepEqual(porActivar(["mia"], []), []);
});

function abrir(activas: string[], defaultTools?: string[]) {
    const oyentes = new Map<string, Function>();
    const puestas: string[][] = [];
    busqueda({
        on: (evento: string, funcion: Function) => oyentes.set(evento, funcion),
        getActiveTools: () => activas,
        getSettings: () => ({ defaultTools }),
        setActiveTools: (nombres: string[]) => puestas.push(nombres),
    } as unknown as ExtensionAPI);
    return { oyentes, puestas };
}

test("las activa al empezar una sesión, conservando las demás, y no en /reload", () => {
    const { oyentes, puestas } = abrir([...DE_PI, "mia"]);
    oyentes.get("session_start")!({ reason: "reload" });
    assert.deepEqual(puestas, []);
    oyentes.get("session_start")!({ reason: "startup" });
    assert.deepEqual(puestas, [[...DE_PI, "mia", ...BUSQUEDA]]);
});

test("no toca las herramientas si no hay nada que activar", () => {
    const { oyentes, puestas } = abrir(DE_PI, DE_PI);
    oyentes.get("session_start")!({ reason: "startup" });
    assert.deepEqual(puestas, []);
});

test("la regla solo va al prompt si están las tres y bash", () => {
    const { oyentes } = abrir([]);
    const reglas = (selectedTools: string[]) => {
        const promptGuidelines: string[] = [];
        oyentes.get("before_agent_start")!({
            systemPromptOptions: { selectedTools, promptGuidelines },
        });
        return promptGuidelines;
    };
    assert.deepEqual(reglas([...DE_PI, ...BUSQUEDA]), [REGLA]);
    assert.deepEqual(reglas(DE_PI), []);
    assert.deepEqual(reglas(["read", ...BUSQUEDA]), []);
});
