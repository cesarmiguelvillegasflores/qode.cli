// A node:test reporter that shows failures as annotations on the page of the run and
// of the pull request. GitHub shows 10 per step, so they go by file.
const CAP = 3500;

export default async function* report(events) {
    const failures = new Map();
    for await (const { type, data } of events) {
        // A file also fails because something inside it fails: that is already counted.
        if (type !== "test:fail" || data.details?.error?.failureType === "subtestsFailed") {
            continue;
        }
        const file = (data.file ?? data.name).replaceAll("\\", "/").replace(/^.*\/(?=tests\/)/, "");
        const cause = data.details?.error?.cause ?? data.details?.error;
        const text = `✖ ${data.name}\n${cause?.message ?? cause}\n${(cause?.stack ?? "").split("\n").filter((line) => /^\s+at .*(tests|src)[\\/]/.test(line)).slice(0, 3).join("\n")}`;
        failures.set(file, [...(failures.get(file) ?? []), text.slice(0, 900)]);
    }
    if (failures.size > 0) {
        yield `::error title=Failing files::${[...failures.keys()].join("%0A")}\n`;
    }
    for (const [file, texts] of failures) {
        const all = texts.join("\n\n").replace(/\x1b\[[0-9;]*m/g, "").slice(0, CAP);
        const escaped = all.replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A");
        yield `::error file=${file},title=${texts.length} in ${file}::${escaped}\n`;
    }
}
