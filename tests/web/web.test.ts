import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { readFlag } from "../../src/extensions/permissions/allowed.ts";
import { decide } from "../../src/extensions/permissions/decision.ts";
import { createRequestInfo } from "../../src/extensions/permissions/request.ts";
import { web } from "../../src/extensions/web/index.ts";
import { toMarkdown } from "../../src/extensions/web/markdown.ts";
import { PART, readPage, sameSite } from "../../src/extensions/web/page.ts";
import { parseReply, search } from "../../src/extensions/web/search.ts";
import { WEB_FETCH_TOOL, WEB_SEARCH_TOOL } from "../../src/shared/web.ts";

const signal = AbortSignal.timeout(20_000);

const PAGES: Record<string, [number, Record<string, string>, string]> = {
    "/page": [200, { "content-type": "text/html; charset=utf-8" }, "<title>T &amp; U</title><p>Hello <b>there</b></p>"],
    "/moved": [301, { location: "/page" }, ""],
    "/away": [302, { location: "https://elsewhere.test/x" }, ""],
    "/loop": [302, { location: "/loop" }, ""],
    "/long": [200, { "content-type": "text/plain" }, "a".repeat(PART) + "end"],
    "/image": [200, { "content-type": "image/png" }, "png"],
    "/missing": [404, { "content-type": "text/plain" }, "not here"],
};

const server = createServer((request, response) => {
    const [status, headers, body] = PAGES[request.url ?? ""] ?? [500, {}, ""];
    response.writeHead(status, headers).end(body);
});
let base = "";
before(async () => {
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

test("a page becomes Markdown without what surrounds its content", () => {
    const { title, text } = toMarkdown(
        `<html><head><title>Docs</title><style>p{}</style></head><body>
         <nav><a href="/x">Menu</a></nav>
         <h1>Title</h1><p>See <a href="/guide">the <em>guide</em></a> &lt;now&gt; &#x41;.</p>
         <ul><li>one</li><li>two</li></ul>
         <pre><code>if (a &lt; b) {
    run();
}</code></pre>
         <script>alert("<p>no</p>")</script><footer>Legal</footer></body></html>`,
        "https://site.test/docs/",
    );
    assert.equal(title, "Docs");
    assert.equal(
        text,
        "# Title\n\nSee [the guide](https://site.test/guide) <now> A.\n\n- one\n- two\n\n```\nif (a < b) {\n    run();\n}\n```",
    );
});

test("the main part is taken when there is one, and a broken page does not hang it", () => {
    const content = "word ".repeat(60);
    assert.equal(toMarkdown(`<p>side</p><main><p>${content}</p></main>`, "https://a.test").text, content.trim());
    assert.equal(toMarkdown(`<p>a < b <3</p>`, "https://a.test").text, "a < b <3");
    const started = performance.now();
    toMarkdown(`<p>x${'<a href="'.repeat(20_000)}`, "https://a.test");
    toMarkdown("<script>".repeat(50_000), "https://a.test");
    assert.ok(performance.now() - started < 5000);
});

test("a page is read, its redirects followed only within the site", async () => {
    const page = await readPage(`${base}/moved`, { signal });
    assert.ok(page.kind === "page");
    assert.deepEqual([page.url, page.title, page.text], [`${base}/page`, "T & U", "Hello there"]);

    const away = await readPage(`${base}/away`, { signal });
    assert.deepEqual(away, { kind: "redirect", url: `${base}/away`, to: "https://elsewhere.test/x" });
    await assert.rejects(readPage(`${base}/loop`, { signal }), /Too many redirects/);

    const url = (address: string) => new URL(address);
    assert.ok(sameSite(url("http://a.test/1"), url("https://www.a.test/2")));
    assert.ok(!sameSite(url("https://a.test"), url("http://a.test")));
    assert.ok(!sameSite(url("https://a.test"), url("https://a.test.evil.test")));
});

test("long pages come in parts, and what is not text or not http is refused", async () => {
    const first = await readPage(`${base}/long`, { signal });
    assert.ok(first.kind === "page");
    assert.deepEqual([first.text.length, first.next, first.total], [PART, PART, PART + 3]);
    const rest = await readPage(`${base}/long`, { signal, offset: first.next! });
    assert.ok(rest.kind === "page");
    assert.deepEqual([rest.text, rest.next], ["end", undefined]);

    await assert.rejects(readPage(`${base}/image`, { signal }), /Not a page of text/);
    await assert.rejects(readPage("file:///etc/passwd", { signal }), /Only http/);
    await assert.rejects(readPage("https://user:key@a.test", { signal }), /user or password/);
});

test("the search sends only the query and reads the answer as events or as JSON", async () => {
    const sent: { headers: Record<string, string>; body: unknown }[] = [];
    const answer = (body: string, status = 200) =>
        (async (_url: unknown, init: RequestInit) => {
            sent.push({ headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) });
            return new Response(body, { status });
        }) as typeof fetch;
    const result = JSON.stringify({ result: { content: [{ type: "text", text: "Title: A" }] } });

    assert.equal(await search("node", 50, { signal, fetcher: answer(`event: message\ndata: ${result}\n\n`) }), "Title: A");
    assert.equal(sent[0]!.headers["x-api-key"], undefined);
    assert.deepEqual((sent[0]!.body as { params: unknown }).params, {
        name: "web_search_exa",
        arguments: { query: "node", objective: "node", numResults: 10 },
    });
    await search("node", 1, { signal, apiKey: "k", fetcher: answer(result) });
    assert.equal(sent[1]!.headers["x-api-key"], "k");

    await assert.rejects(search("n", 1, { signal, fetcher: answer("", 429) }), /EXA_API_KEY/);
    await assert.rejects(search("n", 1, { signal, fetcher: answer(JSON.stringify({ error: { message: "bad" } })) }), /bad/);
    assert.throws(() => parseReply("<html>"), /unreadable/);
});

test("the tools are only registered if no extension of the user offers them", () => {
    for (const [mine, expected] of [
        [[], [WEB_SEARCH_TOOL, WEB_FETCH_TOOL]],
        [["web_search"], [WEB_FETCH_TOOL]],
        [["web_search", "web_fetch"], []],
    ]) {
        const registered: string[] = [];
        let start = () => {};
        web({
            on: (_event: string, handler: () => void) => (start = handler),
            getAllTools: () => mine!.map((name) => ({ name })),
            registerTool: ({ name }: { name: string }) => registered.push(name),
        } as never);
        start();
        assert.deepEqual(registered, expected);
    }
});

test("searching is free; reading a page is asked, reviewed in auto and only allowed by its name", () => {
    const info = (toolName: string, input: object) => createRequestInfo({ toolName, input } as never, process.cwd());
    const search = info(WEB_SEARCH_TOOL, { query: "node" });
    assert.deepEqual(["plan", "manual", "auto"].map((mode) => decide(search.classroom, mode as never)), ["allow", "allow", "allow"]);
    const page = info(WEB_FETCH_TOOL, { url: "https://a.test/\x1b[2J" });
    assert.deepEqual(["plan", "manual", "auto"].map((mode) => decide(page.classroom, mode as never)), ["always-ask", "ask", "review"]);
    assert.ok(page.detail.startsWith("https://a.test/") && !page.detail.includes("\x1b"));
    // Another extension's tool of the usual name is still unknown.
    assert.equal(info("web_fetch", { url: "https://a.test" }).classroom, "other");
    assert.deepEqual(readFlag(`${WEB_FETCH_TOOL},npm test`).list, { bash: ["npm test"], tools: [WEB_FETCH_TOOL] });
});
