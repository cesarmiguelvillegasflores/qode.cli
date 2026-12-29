import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { createDwell } from "../../src/extensions/addons/dwell.ts";
import { createPreviews, readManifest } from "../../src/extensions/addons/store/skillPreview.ts";
import type { FoundSkill } from "../../src/extensions/addons/store/skillSearch.ts";

const found = (skill: string): FoundSkill => ({ repo: "a/b", skill, featured: false });
const answers = (body: unknown, status = 200) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const never = new AbortController().signal;

test("the SKILL.md of a result is asked for by its repository and name", async () => {
    let asked = "";
    const fetcher = (async (url: string) => {
        asked = url;
        return new Response(
            JSON.stringify({
                files: [
                    { path: "docs/SKILL.md", contents: "other" },
                    { path: "SKILL.md", contents: "---\r\nname: x\r\ndescription: Does x.\r\n---\r\n\r\n# Steps\r\n" },
                ],
            }),
        );
    }) as typeof fetch;
    assert.deepEqual(await readManifest(found("x/../y z"), never, fetcher), { description: "Does x.", body: "# Steps" });
    assert.equal(asked, "https://skills.sh/api/download/a/b/x%2F..%2Fy%20z");
});

test("a header that cannot be read is shown as it is", async () => {
    const contents = "---\nname: [\n---\nSteps";
    const files = [{ path: "SKILL.md", contents }];
    assert.deepEqual(await readManifest(found("x"), never, answers({ files })), { description: "", body: contents });
});

test("a name that would change the address is not asked for", async () => {
    let asked = false;
    const fetcher = (async () => {
        asked = true;
        return new Response("{}");
    }) as unknown as typeof fetch;
    await assert.rejects(readManifest(found(".."), never, fetcher));
    assert.equal(asked, false);
});

test("each preview is asked for once, and one that failed again", async () => {
    let asked = 0;
    let body: unknown = {};
    const previews = createPreviews((async () => {
        asked++;
        return new Response(JSON.stringify(body));
    }) as unknown as typeof fetch);
    const skill = found("x");
    assert.equal(previews.get(skill), "waiting");
    await previews.load(skill)!(never);
    assert.equal(previews.get(skill), "failed");
    body = { files: [{ path: "SKILL.md", contents: "Steps" }] };
    await previews.load(skill)!(never);
    assert.deepEqual(previews.get(skill), { description: "", body: "Steps" });
    assert.equal(previews.load(skill), undefined);
    assert.equal(asked, 2);
});

test("one left before it arrived is still to be asked for", async () => {
    const previews = createPreviews(answers({}, 500));
    const left = new AbortController();
    left.abort();
    const skill = found("x");
    await previews.load(skill)!(left.signal);
    assert.equal(previews.get(skill), "waiting");
});

test("only what the user stops on is loaded", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const loaded: string[] = [];
    const signals: AbortSignal[] = [];
    const arrived = mock.fn();
    const dwell = createDwell<{ id: string }>(
        ({ id }) =>
            id === "none"
                ? undefined
                : async (signal) => {
                      loaded.push(id);
                      signals.push(signal);
                  },
        arrived,
    );
    const settle = () => new Promise((done) => setImmediate(done));
    dwell.on({ id: "one" });
    t.mock.timers.tick(100);
    dwell.on({ id: "two" });
    // Drawn again: the wait does not start over.
    t.mock.timers.tick(200);
    dwell.on({ id: "two" });
    t.mock.timers.tick(200);
    await settle();
    assert.deepEqual(loaded, ["two"]);
    assert.equal(arrived.mock.callCount(), 1);

    dwell.on({ id: "none" });
    t.mock.timers.tick(1000);
    assert.equal(signals[0]!.aborted, true);

    // Left while it was loading: nothing is drawn.
    dwell.on({ id: "three" });
    t.mock.timers.tick(1000);
    dwell.stop();
    await settle();
    assert.deepEqual(loaded, ["two", "three"]);
    assert.equal(signals[1]!.aborted, true);
    assert.equal(arrived.mock.callCount(), 1);

    // The closed screen may still be drawn behind another.
    dwell.on({ id: "four" });
    t.mock.timers.tick(1000);
    assert.deepEqual(loaded, ["two", "three"]);
});
