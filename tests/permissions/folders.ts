import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

// Un proyecto temporal junto a una carpeta externa de nombre parecido.
export function createFolders(t: TestContext) {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(root, { recursive: true }));

    const project = join(root, "qode");
    const external = join(root, "qode-otro");
    mkdirSync(join(project, "src"), { recursive: true });
    mkdirSync(external);
    writeFileSync(join(project, "src/a.ts"), "");
    writeFileSync(join(external, "b.ts"), "");
    symlinkSync(join(external, "b.ts"), join(project, "enlace.ts"));
    symlinkSync(external, join(project, "enlace"));
    symlinkSync(join(external, "nuevo.ts"), join(project, "roto.ts"));
    symlinkSync(join(project, "src"), join(project, "interno"));
    symlinkSync(project, join(root, "acceso"));

    return { root, project, external };
}
