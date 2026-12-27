#!/usr/bin/env node
// The `qode` command. A clone runs the sources as they are; the npm package runs what was built
// from them in dist/, because Node does not strip types inside node_modules.
const installed = import.meta.url.includes("/node_modules/");
await import(installed ? "../dist/cli.js" : "./cli.ts");
