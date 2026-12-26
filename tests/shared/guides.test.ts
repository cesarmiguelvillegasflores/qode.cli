import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
    GUIDES,
    ODD_FOLDER,
    RULES_LIMIT,
    createUserRules,
    guidePath,
    guideText,
    readUserRules,
} from "../../src/shared/guides.ts";
import type { GuideId } from "../../src/shared/guides.ts";

const IDS = Object.keys(GUIDES) as GuideId[];
const read = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

test("every Markdown file the model may read is among the guides", () => {
    const files = readdirSync(ODD_FOLDER, { recursive: true, encoding: "utf8" })
        .map((name) => name.replaceAll("\\", "/"))
        .filter((name) => name.endsWith(".md") && !/^(es|tasks)\//.test(name) && name !== "README.md")
        .sort();
    assert.deepEqual(files, Object.values(GUIDES).toSorted());
});

test("each guide has its translation, made from the current original", () => {
    for (const id of IDS) {
        const original = read(guidePath(id, "en"));
        const digest = createHash("sha256").update(original).digest("hex").slice(0, 12);
        const mark = `<!-- translation of odd/${GUIDES[id]} ${digest} -->`;
        assert.equal(
            read(guidePath(id, "es")).split("\n")[0],
            mark,
            `odd/${GUIDES[id]} changed: update odd/es/${GUIDES[id]} and give it that first line`,
        );
    }
});

test("a guide is read without the translation's mark or pi's header", () => {
    for (const id of IDS) {
        for (const language of ["en", "es"] as const) {
            const text = guideText(read(guidePath(id, language)));
            assert.doesNotMatch(text, /^(<!--|---)/, id);
            assert.ok(text.length > 100, id);
        }
    }
    assert.equal(guideText("<!-- m -->\r\n---\r\nname: a\r\n---\r\n\r\n# A\r\n"), "# A");
});

test("the user's rules are sent without comments, and only if something is left", (t) => {
    const folder = mkdtempSync(join(tmpdir(), "qode-rules-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const path = join(folder, "new", "qode-rules.md");

    assert.equal(readUserRules(path), undefined);
    createUserRules("<!-- How to\nuse it -->\n\n", path);
    assert.equal(readUserRules(path), undefined);

    writeFileSync(path, "<!-- help -->\n- Use pnpm <!-- not npm -->.\n");
    assert.equal(readUserRules(path), "- Use pnpm .");
    // What the user wrote is never replaced by the template.
    createUserRules("template", path);
    assert.match(readFileSync(path, "utf8"), /Use pnpm/);

    writeFileSync(path, "a".repeat(RULES_LIMIT + 1));
    const sent = readUserRules(path)!;
    assert.ok(sent.startsWith("a".repeat(RULES_LIMIT)) && sent.endsWith("tell the user.]"));
});
