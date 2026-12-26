import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";

// A temporary project next to an external folder with a similar name.
export function createFolders(t: TestContext) {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "qode-")));
    t.after(() => rmSync(root, { recursive: true }));

    const project = join(root, "qode");
    const external = join(root, "qode-other");
    mkdirSync(join(project, "src"), { recursive: true });
    mkdirSync(external);
    writeFileSync(join(project, "src/a.ts"), "");
    writeFileSync(join(external, "b.ts"), "");
    symlinkSync(join(external, "b.ts"), join(project, "link.ts"));
    symlinkSync(external, join(project, "link"));
    symlinkSync(join(external, "new.ts"), join(project, "broken.ts"));
    symlinkSync(join(project, "src"), join(project, "internal"));
    symlinkSync(project, join(root, "entry"));

    return { root, project, external };
}
