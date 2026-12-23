import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

// Un proyecto temporal junto a una carpeta externa de nombre parecido.
export function crearCarpetas(t: TestContext) {
    const raiz = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(raiz, { recursive: true }));

    const proyecto = join(raiz, "qode");
    const externa = join(raiz, "qode-otro");
    mkdirSync(join(proyecto, "src"), { recursive: true });
    mkdirSync(externa);
    writeFileSync(join(proyecto, "src/a.ts"), "");
    writeFileSync(join(externa, "b.ts"), "");
    symlinkSync(join(externa, "b.ts"), join(proyecto, "enlace.ts"));
    symlinkSync(externa, join(proyecto, "enlace"));
    symlinkSync(join(externa, "nuevo.ts"), join(proyecto, "roto.ts"));
    symlinkSync(join(proyecto, "src"), join(proyecto, "interno"));
    symlinkSync(proyecto, join(raiz, "acceso"));

    return { raiz, proyecto, externa };
}
