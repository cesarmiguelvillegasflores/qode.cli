import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { flujo } from "../../src/extensions/workflow/index.ts";
import { CARPETA_SKILLS, leerReglas } from "../../src/extensions/workflow/methodology.ts";

// Carga la extensión con un Pi mínimo y los ajustes en una carpeta aparte.
function abrir(t: TestContext) {
    const carpeta = mkdtempSync(join(tmpdir(), "qode-flujo-"));
    const anterior = process.env["PI_CODING_AGENT_DIR"];
    process.env["PI_CODING_AGENT_DIR"] = carpeta;
    t.after(() => {
        if (anterior === undefined) delete process.env["PI_CODING_AGENT_DIR"];
        else process.env["PI_CODING_AGENT_DIR"] = anterior;
        rmSync(carpeta, { recursive: true, force: true });
    });

    const manejadores = new Map<string, Function>();
    let comando!: Function;
    const notas: string[] = [];
    flujo({
        on: (evento: string, funcion: Function) => manejadores.set(evento, funcion),
        registerCommand: (_nombre: string, { handler }: { handler: Function }) => (comando = handler),
        events: { on: () => {} },
    } as unknown as ExtensionAPI);

    const ejecutar = (argumentos: string, respuesta?: (opciones: string[]) => string | undefined) =>
        comando(argumentos, {
            ui: {
                notify: (texto: string) => notas.push(texto),
                select: async (_titulo: string, opciones: string[]) => respuesta?.(opciones),
            },
        });
    const reglas = () => {
        const sections: Record<string, string> = {};
        manejadores.get("before_agent_start")!({ systemPromptOptions: { sections } });
        return sections["workflow"];
    };
    const skills = () => manejadores.get("resources_discover")!({}) as { skillPaths: string[] } | undefined;
    return { carpeta, ejecutar, reglas, skills, notas };
}

test("las reglas van en el prompt y las skills se ofrecen, salvo que se apague", async (t) => {
    const { carpeta, ejecutar, reglas, skills } = abrir(t);

    assert.equal(reglas(), leerReglas());
    assert.deepEqual(skills(), { skillPaths: [CARPETA_SKILLS] });

    await ejecutar("off");
    assert.equal(reglas(), undefined);
    assert.equal(skills(), undefined);
    assert.equal(JSON.parse(readFileSync(join(carpeta, "qode.json"), "utf8")).workflow, false);

    await ejecutar("", (opciones) => opciones[0]);
    assert.equal(reglas(), leerReglas());
});

test("cerrar el menú o escribir otra cosa no cambia nada", async (t) => {
    const { ejecutar, reglas, notas } = abrir(t);
    await ejecutar("", () => undefined);
    await ejecutar("quizá");
    assert.equal(reglas(), leerReglas());
    assert.equal(notas.length, 1);
});

test("un ajuste dañado no se sobrescribe", async (t) => {
    const { carpeta, ejecutar, notas } = abrir(t);
    writeFileSync(join(carpeta, "qode.json"), "{roto");
    await ejecutar("off");
    assert.equal(readFileSync(join(carpeta, "qode.json"), "utf8"), "{roto");
    assert.match(notas[0]!, /could not be saved/);
});

test("las reglas son cortas: van en cada petición", () => {
    assert.ok(leerReglas().split(/\s+/).length <= 600);
});

test("cada skill tiene el nombre de su carpeta y una descripción", () => {
    const carpetas = readdirSync(CARPETA_SKILLS);
    assert.ok(carpetas.length > 0);
    for (const carpeta of carpetas) {
        const [, cabecera = ""] = readFileSync(join(CARPETA_SKILLS, carpeta, "SKILL.md"), "utf8").split("---\n");
        assert.match(cabecera, new RegExp(`^name: ${carpeta}$`, "m"));
        assert.match(cabecera, /^description: \S/m);
    }
});

test("las reglas nombran las skills que existen", () => {
    const skills = readdirSync(CARPETA_SKILLS);
    for (const [, nombre] of leerReglas().matchAll(/\b(qode-[a-z-]+) skill/g)) {
        assert.ok(skills.includes(nombre!), nombre);
    }
});
