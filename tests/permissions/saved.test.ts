import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { permissionsPath } from "../../src/extensions/permissions/saved.ts";

test("the permissions file of earlier versions stays in use until there is a new one", (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    assert.equal(permissionsPath(folder), join(folder, "qode-permissions.json"));
    writeFileSync(join(folder, "qode-permisos.json"), "{}");
    assert.equal(permissionsPath(folder), join(folder, "qode-permisos.json"));
    writeFileSync(join(folder, "qode-permissions.json"), "{}");
    assert.equal(permissionsPath(folder), join(folder, "qode-permissions.json"));
});
