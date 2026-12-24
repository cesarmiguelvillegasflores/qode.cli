import assert from "node:assert/strict";
import { test } from "node:test";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { Escena, ladoLibre, ubicarEscenario } from "../../../src/comun/null/escena.ts";
import { ubicar } from "../../../src/comun/null/movimiento.ts";
import type { Escenario } from "../../../src/comun/null/escena.ts";

const PIE = { ayuda: "enter next", cuenta: "1/2" };

function tuiFalsa(filas = 30, columnas = 100) {
    // En orden de apertura: el último se dibuja delante.
    const overlays: { abierto: () => boolean; render: () => string[]; opciones: any }[] = [];
    const tui = {
        terminal: { rows: filas, columns: columnas },
        requestRender() {},
        showOverlay(componente: any, opciones: any) {
            let quitado = false;
            overlays.push({ abierto: () => !quitado, render: () => componente.render(), opciones });
            return { hide: () => (quitado = true), setHidden() {} };
        },
    } as unknown as TUI;
    const abiertos = () => overlays.filter((o) => o.abierto());
    return { tui, overlays, abiertos };
}

const tema = { fg: (_c: string, t: string) => t } as unknown as Theme;

function crear(escenario: Escenario, opciones: { casa?: boolean } = {}) {
    const { tui, overlays, abiertos } = tuiFalsa();
    const avisos: string[] = [];
    let cerrada = 0;
    let actual = escenario;
    const escena = new Escena({
        tui,
        tema: () => tema,
        escenario: () => actual,
        ...(opciones.casa && { casa: () => ({ id: "null", fila: 20, col: 1, ancho: 7, alto: 4 }) }),
        avisar: (lugar) => void avisos.push(lugar),
        alCerrar: () => void cerrada++,
    });
    escena.actualizar(Date.now() + 1000);
    return {
        escena,
        overlays,
        abiertos,
        avisos,
        cerrada: () => cerrada,
        cambiar: (nuevo: Escenario) => (actual = nuevo),
        texto: () => abiertos().flatMap((o) => o.render()).join("\n"),
    };
}

test("enmarca la zona, habla en el globo y al cerrar lo quita todo", () => {
    const t = crear({ texto: "This is the model.", pie: PIE, zona: { id: "modelo", fila: 0, col: 40, ancho: 10, alto: 1 } });
    assert.match(t.texto(), /This is the model\./);
    // null, el globo y las piezas del marco.
    assert.ok(t.abiertos().length > 2);
    t.escena.cerrar();
    assert.equal(t.abiertos().length, 0);
    assert.equal(t.cerrada(), 1);
    t.escena.cerrar();
    assert.equal(t.cerrada(), 1);
});

test("al frente vuelve a abrir sus overlays después de los demás", () => {
    const t = crear({ texto: "Hi.", pie: PIE, zona: { id: "x", fila: 5, col: 5, ancho: 4, alto: 1 } });
    const antes = t.abiertos().length;
    const menu = t.overlays.length;
    t.escena.alFrente();
    assert.equal(t.abiertos().length, antes);
    // Todos los abiertos son posteriores a lo que había.
    assert.ok(t.abiertos().every((o) => t.overlays.indexOf(o) >= menu));
    assert.match(t.texto(), /Hi\./);
});

test("sale de su sitio, vuelve a él y avisa dónde está", () => {
    const t = crear({ texto: "Hi.", pie: PIE }, { casa: true });
    assert.deepEqual(t.avisos, ["saliendo"]);
    t.escena.actualizar(Date.now() + 5000);
    assert.deepEqual(t.avisos, ["saliendo", "fuera"]);
    t.escena.volver();
    t.escena.actualizar(Date.now() + 10_000);
    assert.deepEqual(t.avisos, ["saliendo", "fuera", "volviendo", "en-casa"]);
    assert.equal(t.cerrada(), 1);
});

test("habla desde su casa sin salir, sale para señalar y vuelve a hablar", () => {
    const casa = { id: "null", fila: 20, col: 1, ancho: 7, alto: 4 };
    const enCasa = { texto: "Hi.", pie: PIE, enCasa: casa };
    const t = crear(enCasa, { casa: true });
    const globo = () => t.abiertos().find((o) => o.render().some((l) => l.includes("enter next")))!;
    assert.deepEqual(t.avisos, []);
    // Pegado encima de null, con la colita sobre él.
    assert.equal(globo().opciones.row + globo().render().length, 20);
    assert.equal(globo().opciones.col + globo().render().at(-1)!.indexOf("▼"), 4);
    // El chat crece: el globo sube y null no viaja.
    t.cambiar({ ...enCasa, enCasa: { ...casa, fila: 17, alto: 7 } });
    t.escena.actualizar(Date.now() + 1100);
    assert.equal(globo().opciones.row + globo().render().length, 17);
    assert.deepEqual(t.avisos, []);

    t.cambiar({ texto: "Look.", pie: PIE, zona: { id: "x", fila: 0, col: 40, ancho: 5, alto: 1 } });
    t.escena.actualizar(Date.now() + 2000);
    assert.deepEqual(t.avisos, ["saliendo"]);
    t.escena.actualizar(Date.now() + 4000);
    assert.match(globo().render().join(""), /◀/);
    t.cambiar(enCasa);
    t.escena.actualizar(Date.now() + 5000);
    t.escena.actualizar(Date.now() + 7000);
    assert.deepEqual(t.avisos, ["saliendo", "fuera", "volviendo", "en-casa"]);
    // Ya está en su sitio: termina en el acto, sin otro viaje.
    t.escena.volver();
    assert.equal(t.cerrada(), 1);
    assert.equal(t.avisos.length, 4);
});

test("al salir crece y al volver encoge, por todos los tamaños", (t) => {
    t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 1_000_000 });
    const { tui, overlays } = tuiFalsa();
    const escena = new Escena({
        tui,
        tema: () => tema,
        escenario: () => ({ texto: "Hi.", pie: PIE }),
        casa: () => ({ id: "null", fila: 20, col: 1, ancho: 7, alto: 4 }),
    });
    const anchos: number[] = [];
    const seguir = () => {
        anchos.length = 0;
        for (let i = 0; i < 100 && escena.abierta; i++) {
            anchos.push(overlays[0]!.opciones.width);
            t.mock.timers.tick(16);
        }
    };
    escena.actualizar();
    seguir();
    assert.equal(anchos[0], 7);
    // Entero, con la columna que lo separa del globo.
    assert.equal(anchos.at(-1), 15);
    assert.ok(new Set(anchos).size >= 8);
    escena.volver();
    seguir();
    assert.equal(anchos[0], 15);
    assert.equal(anchos.at(-1), 7);
    assert.ok(new Set(anchos).size >= 8);
    assert.ok(!escena.abierta);
});

test("sin zona va arriba a la derecha, abajo o en el centro", () => {
    const bloque = { ancho: 40, alto: 8 };
    const pantalla = { filas: 30, columnas: 100 };
    const base = { texto: "", pie: PIE };
    assert.deepEqual(ubicarEscenario({ ...base, lugar: "arriba" }, bloque, pantalla), { fila: 1, col: 59 });
    assert.deepEqual(ubicarEscenario({ ...base, lugar: "abajo" }, bloque, pantalla), { fila: 22, col: 30 });
    assert.deepEqual(ubicarEscenario(base, bloque, pantalla), { fila: 11, col: 30 });
    // Nunca fuera de una pantalla pequeña.
    assert.deepEqual(ubicarEscenario({ ...base, lugar: "arriba" }, bloque, { filas: 5, columnas: 30 }), { fila: 0, col: 0 });
});

test("junto a otra zona: se pone a su lado y sigue enmarcando la suya", () => {
    const bloque = { ancho: 40, alto: 8 };
    const pantalla = { filas: 40, columnas: 100 };
    const menu = { id: "menu", fila: 10, col: 17, ancho: 66, alto: 20 };
    const fila = { id: "comando:skill:x", fila: 15, col: 18, ancho: 64, alto: 1 };
    // Debajo del menú, no de la fila.
    assert.equal(ubicarEscenario({ texto: "", pie: PIE, zona: fila, junto: menu }, bloque, pantalla).fila, 31);
});

test("al lado de un panel: a su izquierda si cabe, si no a su derecha, y si no debajo", () => {
    const bloque = { ancho: 44, alto: 9 };
    const pantalla = { filas: 40, columnas: 110 };
    const base = { texto: "", pie: PIE };
    const corrido = { id: "menu", fila: 7, col: 44, ancho: 66, alto: 27 };
    assert.deepEqual(ubicarEscenario({ ...base, alLado: corrido }, bloque, pantalla), { fila: 7, col: 0 });
    assert.deepEqual(ladoLibre(corrido, pantalla), { lado: "izquierda", columnas: 43 });
    const aLaIzquierda = { ...corrido, col: 0 };
    assert.deepEqual(ladoLibre(aLaIzquierda, pantalla), { lado: "derecha", columnas: 43 });
    assert.deepEqual(ladoLibre(aLaIzquierda, { filas: 40, columnas: 140 }), { lado: "derecha", columnas: 73 });
    assert.deepEqual(ubicarEscenario({ ...base, alLado: aLaIzquierda }, bloque, { filas: 40, columnas: 140 }), {
        fila: 7,
        col: 67,
    });
    // Centrado en 110 columnas no cabe a ningún lado: va debajo o encima.
    const centrado = { ...corrido, col: 22 };
    assert.equal(ladoLibre(centrado, pantalla), undefined);
    assert.deepEqual(
        ubicarEscenario({ ...base, alLado: centrado }, bloque, pantalla),
        ubicar(centrado, false, bloque, pantalla),
    );
});

test("al lado de un panel el globo se estrecha para caber", () => {
    const { tui, abiertos } = tuiFalsa(40, 110);
    const escena = new Escena({
        tui,
        tema: () => tema,
        escenario: () => ({
            texto: "These are your skills. Move to one and press Tab: it's written in the chat for you.",
            pie: { ayuda: "your turn · → skip · esc exit", cuenta: "3/6", ancho: 50 },
            alLado: { id: "menu", fila: 7, col: 44, ancho: 66, alto: 27 },
        }),
    });
    escena.actualizar(Date.now() + 1000);
    const globo = abiertos().find((o) => o.render().some((l) => l.includes("skills")))!;
    // Null (14) y el globo caben en las 43 columnas libres.
    assert.ok(globo.opciones.col + globo.opciones.width <= 43);
    escena.cerrar();
});

test("un clic en un botón del globo hace su acción; fuera de los botones, nada", () => {
    const pulsados: string[] = [];
    const componentes: any[] = [];
    const { tui } = tuiFalsa(40, 110);
    const mostrar = tui.showOverlay.bind(tui);
    (tui as any).showOverlay = (componente: any, opciones: any) => {
        componentes.push(componente);
        return mostrar(componente, opciones);
    };
    const escena = new Escena({
        tui,
        tema: () => tema,
        escenario: () => ({ texto: "Hi.", pie: { ayuda: "enter next · esc exit", cuenta: "1/2", acciones: ["saltar", "salir"] } }),
        alPulsar: (accion) => void pulsados.push(accion),
    });
    escena.actualizar(Date.now() + 1000);
    const globo = componentes.find((c) => c.render().some((l: string) => l.includes("Hi.")));
    const lineas: string[] = globo.render();
    const fila = lineas.findIndex((l) => l.includes("esc exit"));
    const col = lineas[fila]!.indexOf("esc exit");
    const raton = (type: string, x: number, y: number) => globo.handleMouse({ type, button: "left", x, y });
    assert.deepEqual(raton("press", col + 2, fila), { handled: true });
    raton("click", col + 2, fila);
    raton("click", lineas[fila]!.indexOf("enter next"), fila);
    assert.deepEqual(pulsados, ["salir", "saltar"]);
    // El texto no es un botón.
    assert.equal(raton("click", lineas[1]!.indexOf("Hi."), 1), undefined);
    escena.cerrar();
});
