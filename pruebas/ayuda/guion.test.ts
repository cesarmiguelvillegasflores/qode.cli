import assert from "node:assert/strict";
import { test } from "node:test";
import { Historial } from "../../src/extensiones/ayuda/estado.ts";
import type { Estado, Pantalla } from "../../src/extensiones/ayuda/estado.ts";
import { Guion } from "../../src/extensiones/ayuda/guion.ts";
import type { PasoLeccion } from "../../src/extensiones/ayuda/lecciones.ts";

const decir = (texto: string) => () => texto;

function estado(pantalla: Pantalla = "chat", historial = new Historial(), chat = ""): Estado {
    return { pantalla, chat, trabajando: false, modo: "manual", historial };
}

// Como la lección de proveedor.
const PASOS: PasoLeccion[] = [
    { texto: decir("que") },
    { texto: decir("login"), hecho: (e) => e.historial.vio("login") },
    { texto: decir("en login"), hecho: (e) => e.pantalla !== "login", en: ["login"] },
    { texto: decir("claves") },
];

const dice = (guion: Guion) => guion.paso?.texto({} as never, estado());

test("el historial sabe qué vio, qué envió y qué respondió el agente después", () => {
    const h = new Historial();
    assert.equal(h.vio("login"), false);
    h.agregar({ tipo: "pantalla", pantalla: "login" });
    h.agregar({ tipo: "respuesta" });
    h.agregar({ tipo: "envio", texto: " /skill:pdf hazlo" });
    assert.equal(h.vio("login"), true);
    assert.equal(h.envio(), true);
    assert.equal(h.envio("/skill:"), true);
    assert.equal(h.envio("/mcp"), false);
    // La respuesta fue antes del envío.
    assert.equal(h.respuestaTrasEnvio("/skill:"), false);
    h.agregar({ tipo: "respuesta" });
    assert.equal(h.respuestaTrasEnvio("/skill:"), true);
    assert.equal(h.hubo("modelo"), false);
});

test("los pasos de explicar siguen con Enter y los de hacer, con lo que pasa", () => {
    const h = new Historial();
    const guion = new Guion(PASOS);
    assert.equal(guion.avanzar(estado("chat", h)), false);
    assert.equal(guion.esManual, true);
    guion.seguir();
    assert.equal(dice(guion), "login");
    // Enter no termina un paso de hacer.
    guion.seguir();
    assert.equal(dice(guion), "login");
    // Abre /login: el paso se cumple y null comenta la lista mientras se ve.
    h.agregar({ tipo: "pantalla", pantalla: "login" });
    guion.avanzar(estado("login", h));
    assert.equal(dice(guion), "en login");
    // Al cerrarla, sigue.
    guion.avanzar(estado("chat", h));
    assert.equal(dice(guion), "claves");
});

test("si el usuario se adelanta, null lo alcanza", () => {
    const h = new Historial();
    const guion = new Guion(PASOS);
    // Abrió y cerró /login mientras null aún explicaba.
    h.agregar({ tipo: "pantalla", pantalla: "login" });
    guion.avanzar(estado("chat", h));
    assert.equal(dice(guion), "que");
    guion.seguir();
    guion.avanzar(estado("chat", h));
    assert.equal(dice(guion), "claves");
});

test("atrás vuelve al paso de explicar anterior; → salta cualquiera", () => {
    const h = new Historial();
    const guion = new Guion(PASOS);
    guion.seguir();
    guion.saltar();
    assert.equal(dice(guion), "en login");
    guion.atras();
    assert.equal(dice(guion), "que");
    guion.saltar();
    guion.saltar();
    guion.saltar();
    guion.saltar();
    assert.equal(guion.terminado, true);
    guion.saltar();
    assert.equal(guion.numero, 4);
    guion.avanzar(estado("chat", h));
    assert.equal(guion.terminado, true);
});
