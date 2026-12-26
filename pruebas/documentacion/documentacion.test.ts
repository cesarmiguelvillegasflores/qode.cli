import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../..", import.meta.url));
// Lo que solo está en dev va con su dirección completa: a main no llega.
const EN_DEV = /^https:\/\/github\.com\/cesarmiguelvillegasflores\/qode\.cli\/(?:blob|tree)\/dev\//;
const EN_MAIN = /^(?:(?:docs\/)?README(?:\.es)?\.md|CHANGELOG(?:\.es)?\.md|LICENSE|(?:imagenes|reglas|skills|docs\/en|docs\/es)\/.+)$/;

const leer = (archivo: string) => readFileSync(join(RAIZ, archivo), "utf8");
const paginas = (carpeta: string) =>
    readdirSync(join(RAIZ, carpeta), { recursive: true, encoding: "utf8" })
        .filter((nombre) => nombre.endsWith(".md"))
        .map((nombre) => `${carpeta}/${nombre.replaceAll("\\", "/")}`)
        .sort();

const TODAS = [
    ...["README", "CONTRIBUTING", "CHANGELOG", "docs/README"].flatMap((nombre) => [`${nombre}.md`, `${nombre}.es.md`]),
    ...paginas("docs/en"),
    ...paginas("docs/es"),
];

// Sin los bloques de código, donde un paréntesis no es un enlace.
const prosa = (texto: string) => texto.replace(/^```[^]*?^```/gm, "");

const enlaces = (texto: string) =>
    [...prosa(texto).matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)].map(([, uno, otro]) => (uno ?? otro)!);

// Como los pone GitHub en cada título.
const anclas = (texto: string) =>
    [...prosa(texto).matchAll(/^#+ (.+)$/gm)].map(([, titulo]) =>
        titulo!.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-"),
    );

test("ningún enlace ni imagen de la documentación está roto", () => {
    for (const pagina of TODAS) {
        for (const enlace of enlaces(leer(pagina))) {
            const [ruta, ancla] = enlace.replace(EN_DEV, "/").split("#") as [string, string?];
            if (/^[a-z]+:/.test(ruta)) {
                continue;
            }
            const destino = ruta === "" ? pagina : ruta.startsWith("/") ? ruta.slice(1) : join(dirname(pagina), ruta);
            assert.ok(existsSync(join(RAIZ, destino)), `${pagina}: ${enlace}`);
            if (ancla !== undefined) {
                assert.ok(anclas(leer(destino)).includes(ancla), `${pagina}: ${enlace}`);
            }
        }
    }
});

test("las páginas de main solo enlazan entre ellas lo que hay en main", () => {
    for (const pagina of TODAS.filter((suya) => EN_MAIN.test(suya))) {
        for (const enlace of enlaces(leer(pagina))) {
            const destino = join(dirname(pagina), enlace.split("#")[0]!).replaceAll("\\", "/");
            assert.ok(/^(https?:|#)/.test(enlace) || EN_MAIN.test(destino), `${pagina}: ${enlace}`);
        }
    }
});

test("cada página está en los dos idiomas, con los mismos apartados e imágenes", () => {
    const forma = (pagina: string) => {
        const texto = leer(pagina);
        return {
            titulos: [...prosa(texto).matchAll(/^(#+) /gm)].map(([, nivel]) => nivel),
            filas: (texto.match(/^\|/gm) ?? []).length,
            capturas: enlaces(texto).filter((enlace) => enlace.endsWith(".webp")).map((enlace) => enlace.split("/").at(-1)),
        };
    };
    const parejas = TODAS.filter((pagina) => pagina.startsWith("docs/en/") || (!pagina.startsWith("docs/es/") && !pagina.endsWith(".es.md")));
    const vistas = new Set<string>();
    for (const pagina of parejas) {
        const suya = pagina.startsWith("docs/en/")
            ? join(dirname(pagina), enlaces(leer(pagina)).find((enlace) => enlace.includes("/es/"))!).replaceAll("\\", "/")
            : pagina.replace(/\.md$/, ".es.md");
        vistas.add(suya);
        assert.deepEqual(forma(suya), forma(pagina), suya);
    }
    assert.deepEqual(paginas("docs/es").filter((pagina) => !vistas.has(pagina)), []);
});

test("el índice lleva a todas las páginas", () => {
    for (const [indice, carpeta] of [["docs/README.md", "docs/en"], ["docs/README.es.md", "docs/es"]] as const) {
        const suyos = enlaces(leer(indice)).map((enlace) => `docs/${enlace}`);
        assert.deepEqual(paginas(carpeta).filter((pagina) => !suyos.includes(pagina)), []);
    }
});

test("la versión de package.json es la última de los dos registros de cambios", () => {
    const versiones = (archivo: string) => [...leer(archivo).matchAll(/^## \[(.+?)\] - (\S+)$/gm)].map(([, version, fecha]) => [version, fecha]);
    const { version } = JSON.parse(leer("package.json")) as { version: string };
    assert.deepEqual(versiones("CHANGELOG.es.md"), versiones("CHANGELOG.md"));
    assert.equal(versiones("CHANGELOG.md")[0]![0], version);
});
