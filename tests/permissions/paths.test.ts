import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { locate } from "../../src/extensions/permissions/paths.ts";
import { createFolders } from "./folders.ts";

test("recognizes what stays inside the project", (t) => {
    const { root, project } = createFolders(t);
    const paths = [
        "src/a.ts",
        "new/folder/c.ts",
        "src/../src/a.ts",
        "../qode/src/a.ts",
        "..hidden",
        "internal/a.ts",
        join(project, "src/a.ts"),
        pathToFileURL(join(project, "src/a.ts")).href,
    ];
    for (const path of paths) {
        assert.equal(locate(path, project).kind, "inside", path);
    }
    // The project itself may have been opened through a link.
    assert.equal(locate("src/a.ts", join(root, "entry")).kind, "inside");
});

test("recognizes what stays outside and its real target", (t) => {
    const { root, project, external } = createFolders(t);
    const cases: [string, string][] = [
        ["../c.ts", join(root, "c.ts")],
        ["src/../../c.ts", join(root, "c.ts")],
        ["../qode-other/b.ts", join(external, "b.ts")],
        ["link.ts", join(external, "b.ts")],
        ["link/new/c.ts", join(external, "new/c.ts")],
        [join(external, "b.ts"), join(external, "b.ts")],
        [pathToFileURL(join(external, "b.ts")).href, join(external, "b.ts")],
    ];
    for (const [path, target] of cases) {
        assert.deepEqual(locate(path, project), { kind: "outside", target }, path);
    }
    assert.equal(locate("~", project).kind, "outside");
    assert.equal(locate("~/qode-missing", homedir()).kind, "inside");
});

test("does not accept a path it cannot check", (t) => {
    const { project } = createFolders(t);
    // Windows does not tell a missing folder from a file used as a folder: it does not let you
    // write there.
    const inAFile = process.platform === "win32" ? [] : ["src/a.ts/c.ts"];
    for (const path of ["broken.ts", "broken.ts/c.ts", ...inAFile, "file://%"]) {
        assert.equal(locate(path, project).kind, "uncertain", path);
    }
    assert.equal(locate("c.ts", project, { mustExist: true }).kind, "uncertain");
});
