import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleWidth } from "@earendil-works/pi-tui";
import { celdasLlenas, dibujarLinea, formatearCosto, zonasDeLinea } from "../../src/extensiones/barra/linea.ts";
import type { Datos } from "../../src/extensiones/barra/linea.ts";

const DATOS: Datos = {
    carpeta: "~/Projects/qode_cli",
    rama: "main",
    cambio: { ruta: "src/cli.ts", agregadas: 12, borradas: 3 },
    modelo: "claude-opus-5-5",
    nivel: "high",
};

function dibujar(datos: Datos, ancho: number) {
    return dibujarLinea(datos, ancho, (_color, texto) => texto);
}

test("muestra todos los datos en orden", () => {
    assert.equal(
        dibujar(DATOS, 120),
        " qode.cli · ~/Projects/qode_cli · main · src/cli.ts +12 -3 · claude-opus-5-5 high",
    );
});

test("omite lo que no hay", () => {
    assert.equal(dibujar({ carpeta: "/tmp" }, 80), " qode.cli · /tmp · no model");
    assert.equal(
        dibujar({ carpeta: "/tmp", modelo: "m", cambio: { ruta: "foto.png" } }, 80),
        " qode.cli · /tmp · foto.png · m",
    );
    assert.equal(
        dibujar({ carpeta: "/tmp", modelo: "m", cambio: { ruta: "n.ts", agregadas: 4 } }, 80),
        " qode.cli · /tmp · n.ts +4 · m",
    );
});

test("acorta primero las rutas por el inicio", () => {
    const largos = { ...DATOS, carpeta: `~/${"carpeta/".repeat(10)}final` };
    const linea = dibujar(largos, 80);
    assert.equal(visibleWidth(linea), 80);
    assert.match(linea, /qode\.cli · …\S*final · main · src\/cli\.ts \+12 -3 · claude-opus-5-5 high$/);
});

test("quita el archivo, la rama y la carpeta cuando acortar no basta", () => {
    // Sin el archivo la carpeta vuelve a caber entera.
    assert.equal(dibujar(DATOS, 64), " qode.cli · ~/Projects/qode_cli · main · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 54), " qode.cli · …ts/qode_cli · main · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 49), " qode.cli · …ects/qode_cli · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 44), " qode.cli · claude-opus-5-5 high");
    assert.equal(dibujar(DATOS, 20), " qode.cli");
    assert.equal(dibujar(DATOS, 3), " q…");
});

test("ninguna línea supera el ancho", () => {
    const raros: Datos = {
        carpeta: `~/${"日本語/".repeat(30)}final`,
        rama: "rama-".repeat(40),
        cambio: { ruta: "👍/".repeat(50), agregadas: 1, borradas: 2 },
        modelo: "模型".repeat(30),
        nivel: "xhigh",
    };
    for (let ancho = 0; ancho <= 200; ancho++) {
        for (const datos of [DATOS, raros]) {
            assert.ok(visibleWidth(dibujar(datos, ancho)) <= ancho, `ancho ${ancho}`);
        }
    }
});

test("escapa los caracteres de control", () => {
    const linea = dibujar({ carpeta: "/tmp", rama: "a\u001b[2Kb", modelo: "m" }, 80);
    assert.match(linea, /a\\u001b\[2Kb/);
});

test("las zonas coinciden con lo dibujado", () => {
    for (const ancho of [120, 60, 30, 12, 3]) {
        const linea = dibujar(DATOS, ancho);
        const zonas = zonasDeLinea(DATOS, ancho);
        for (const { fila, col, ancho: medida, alto } of zonas) {
            assert.equal(fila, 0);
            assert.equal(alto, 1);
            const trozo = linea.slice(col, col + medida);
            assert.equal(trozo.trim(), trozo);
            assert.notEqual(trozo, "");
            // Los lados del marco caen en espacios o fuera de la línea.
            assert.match(linea[col - 1] ?? " ", / /);
            assert.match(linea[col + medida] ?? " ", / /);
        }
    }
    assert.deepEqual(
        zonasDeLinea(DATOS, 120).map(({ id }) => id),
        ["qode", "carpeta", "rama", "cambio", "modelo"],
    );
    assert.deepEqual(zonasDeLinea(DATOS, 1), []);
});

const CON_CONSUMO: Datos = {
    ...DATOS,
    consumo: { contexto: 6, costo: 0, uso: { porcentaje: 10 } },
};

test("pone el consumo a la derecha, con un margen", () => {
    const linea = dibujar(CON_CONSUMO, 160);
    assert.equal(visibleWidth(linea), 160);
    assert.match(linea, /^ qode\.cli · ~\/Projects\/qode_cli · main · src\/cli\.ts \+12 -3 · claude-opus-5-5 high {3,}/);
    assert.match(linea, / ctx ▱▱▱▱▱▱▱▱ 6% ◇ \$0\.000 ◇ usage ▰▱▱▱▱▱▱▱ 10% $/);
});

test("sin límite muestra lo gastado, y sin dato omite el uso", () => {
    assert.match(
        dibujar({ carpeta: "/tmp", modelo: "m", consumo: { contexto: null, costo: 0.5, uso: { gastado: 3 } } }, 80),
        / ctx \? ◇ \$0\.500 ◇ usage \$3\.000 $/,
    );
    assert.match(dibujar({ carpeta: "/tmp", modelo: "m", consumo: { contexto: 0, costo: 0 } }, 80), /\$0\.000 $/);
});

test("al faltar sitio quita primero las barras y luego los segmentos", () => {
    assert.match(dibujar(CON_CONSUMO, 120), /ctx 6% ◇ \$0\.000 ◇ usage 10% $/);
    // Caen el archivo, la rama y el costo, y se acorta la carpeta.
    assert.equal(dibujar(CON_CONSUMO, 70), " qode.cli · …cts/qode_cli · claude-opus-5-5 high   ctx 6% ◇ usage 10% ");
    assert.equal(dibujar(CON_CONSUMO, 20), " qode.cli");
});

test("con consumo, ninguna línea supera el ancho y las zonas coinciden", () => {
    for (let ancho = 0; ancho <= 200; ancho++) {
        const linea = dibujar(CON_CONSUMO, ancho);
        assert.ok(visibleWidth(linea) <= ancho, `ancho ${ancho}`);
        for (const { col, ancho: medida } of zonasDeLinea(CON_CONSUMO, ancho)) {
            const trozo = [...linea].slice(col, col + medida).join("");
            assert.equal(trozo.trim(), trozo);
            assert.notEqual(trozo, "");
        }
    }
    assert.deepEqual(
        zonasDeLinea(CON_CONSUMO, 200).map(({ id }) => id),
        ["qode", "carpeta", "rama", "cambio", "modelo", "contexto", "costo", "uso"],
    );
    const [uso] = zonasDeLinea(CON_CONSUMO, 200).filter(({ id }) => id === "uso");
    assert.equal(uso && uso.col + uso.ancho, 199);
});

test("la barra de consumo redondea entre 0 y 8 celdas, y el costo sus decimales", () => {
    assert.deepEqual([0, 6, 10, 50, 100, 140, -5].map(celdasLlenas), [0, 0, 1, 4, 8, 8, 0]);
    assert.deepEqual([0, 1.23456, 12.5].map(formatearCosto), ["$0.000", "$1.235", "$12.50"]);
});
