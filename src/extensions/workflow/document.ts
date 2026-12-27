import type { Language } from "../../shared/language.ts";
import type { Task, TaskStatus } from "../../shared/tasks.ts";

// The task document: Markdown that the user can read and edit, with the sections of ODD
// (Specs, Tasks, Log) and one for the risk. qode changes only the lines it needs, so whatever
// else is written in it stays.

type Section = "specs" | "tasks" | "risk" | "log";

// The headings and labels, in the language the document is written in. Reading accepts both.
const WORDS = {
    en: {
        plan: "Plan",
        specs: "Specs",
        tasks: "Tasks",
        risk: "Risk",
        log: "Log",
        objective: "Objective",
        base: "Base",
        branch: "Branch",
        commits: "Commits",
        eachTask: "after each task",
        whenAsked: "only when asked",
        unassessed: "Not assessed yet.",
        started: "Work started.",
        evidence: "Evidence",
        note: "Note",
        level: "Risk level",
        high: "high",
        unverified: "Closed without a verifier's approval, by the user's choice, although its risk is high.",
    },
    es: {
        plan: "Plan",
        specs: "Requisitos",
        tasks: "Tareas",
        risk: "Riesgo",
        log: "Registro",
        objective: "Objetivo",
        base: "Base",
        branch: "Rama",
        commits: "Commits",
        eachTask: "al terminar cada tarea",
        whenAsked: "solo cuando se pidan",
        unassessed: "Sin evaluar.",
        started: "Trabajo iniciado.",
        evidence: "Evidencia",
        note: "Nota",
        level: "Nivel de riesgo",
        high: "alto",
        unverified: "Cerrado sin la aprobación de un verificador, por decisión del usuario, aunque su riesgo es alto.",
    },
} satisfies Record<Language, Record<string, string>>;

const MARKS: Record<TaskStatus, string> = { pending: " ", in_progress: "~", completed: "x" };

const TASK_LINE = /^- \[([ ~xX])\]\s+(.*)$/;
// "T1 — " before the title, also in bold, as other tools write it.
const TASK_ID = /^(?:\*\*)?T(\d+)\b\s*(?:[—–:.-]\s*)?/;

export interface NewWork {
    title: string;
    objective: string;
    branch?: string | undefined;
    // The one the new branch started from.
    base?: string | undefined;
    eachTask: boolean;
    requirements: readonly string[];
    tasks: readonly string[];
    // The one the user approved, as it was shown to them.
    plan?: string | undefined;
}

export interface Change {
    // From 1, in the order of the list.
    step: number;
    status: TaskStatus;
    evidence?: string;
    note?: string;
}

export interface Changes {
    requirements?: readonly string[];
    add?: readonly string[];
    updates?: readonly Change[];
    risk?: string;
    // It is checked by a verifier before it is closed. It is not taken back.
    highRisk?: boolean;
    // It is closed without the verifier its risk asks for: it goes in the log.
    unverified?: boolean;
    log?: string;
}

export interface WorkDocument {
    title: string;
    tasks: Task[];
    highRisk?: true;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

// A list item whose further lines are indented, so that none of them reads as a heading.
function item(prefix: string, text: string) {
    const [first = "", ...rest] = text.trim().split(/\r?\n/);
    return [`${prefix}${first}`, ...rest.map((line) => (line === "" ? "" : `  ${line}`))];
}

// The plan inside a section: its titles go below the document's, and a code block left open is
// closed, so that nothing of it reads as a section or hides the ones after it.
function quoted(plan: string) {
    let fenced = false;
    const lines = plan.trim().split(/\r?\n/).map((line) => {
        if (/^(```|~~~)/.test(line)) {
            fenced = !fenced;
        }
        return fenced ? line : line.replace(/^#{1,2}(?=\s|$)/, "###");
    });
    return fenced ? [...lines, "```"] : lines;
}

export function newDocument(work: NewWork, language: Language, date: string) {
    const w = WORDS[language];
    return [
        `# ${oneLine(work.title)}`,
        "",
        `- ${w.objective}: ${oneLine(work.objective)}`,
        ...(work.base ? [`- ${w.base}: ${work.base}`] : []),
        ...(work.branch ? [`- ${w.branch}: ${work.branch}`] : []),
        `- ${w.commits}: ${work.eachTask ? w.eachTask : w.whenAsked}`,
        "",
        ...(work.plan?.trim() ? [`## ${w.plan}`, "", ...quoted(work.plan), ""] : []),
        `## ${w.specs}`,
        "",
        ...work.requirements.flatMap((text, i) => item(`- S${i + 1}. `, text)),
        "",
        `## ${w.tasks}`,
        "",
        ...work.tasks.map((title, i) => `- [ ] T${i + 1} — ${oneLine(title)}`),
        "",
        `## ${w.risk}`,
        "",
        w.unassessed,
        "",
        `## ${w.log}`,
        "",
        `- ${date}: ${w.started}`,
        "",
    ].join("\n");
}

// The lines of a section: from after its heading to the next one. Headings inside a code block
// do not count.
function findSection(lines: readonly string[], section: Section) {
    const headings = new Set(Object.values(WORDS).map((w) => w[section].toLowerCase()));
    let start: number | undefined;
    let fenced = false;
    for (const [i, line] of lines.entries()) {
        if (/^(```|~~~)/.test(line)) {
            fenced = !fenced;
        }
        const heading = fenced ? undefined : /^##\s+(.*?)\s*$/.exec(line)?.[1];
        if (heading === undefined) {
            continue;
        }
        if (start !== undefined) {
            return { start, end: i };
        }
        if (headings.has(heading.toLowerCase())) {
            start = i + 1;
        }
    }
    return start === undefined ? undefined : { start, end: lines.length };
}

// The language a document is written in, by its tasks heading.
function languageOf(lines: readonly string[]): Language {
    const tasks = findSection(lines, "tasks");
    return tasks && lines[tasks.start - 1]!.includes(WORDS.es.tasks) ? "es" : "en";
}

// Where each task is, with its further (indented) lines.
function findTasks(lines: readonly string[]) {
    const section = findSection(lines, "tasks");
    const found: { at: number; end: number; mark: string; rest: string }[] = [];
    for (let i = section?.start ?? 0; section && i < section.end; i++) {
        const match = TASK_LINE.exec(lines[i]!);
        if (!match) {
            continue;
        }
        let end = i + 1;
        while (end < section.end && /^\s+\S/.test(lines[end]!)) {
            end++;
        }
        found.push({ at: i, end, mark: match[1]!, rest: match[2]! });
    }
    return found;
}

// The "- Evidence: …" or "- Note: …" line under a task, in either language.
function detailLine(lines: readonly string[], task: { at: number; end: number }, detail: "evidence" | "note") {
    const labels = Object.values(WORDS).map((w) => w[detail]);
    for (let i = task.at + 1; i < task.end; i++) {
        const match = /^\s+-\s+([^:]+):\s*(.*)$/.exec(lines[i]!);
        if (match && labels.includes(match[1]!)) {
            return { at: i, text: match[2]! };
        }
    }
    return undefined;
}

export function readDocument(text: string): WorkDocument {
    const lines = text.split(/\r?\n/);
    const title = lines.map((line) => /^#\s+(.*?)\s*$/.exec(line)?.[1]).find(Boolean) ?? "";
    const tasks = findTasks(lines).map((task): Task => {
        const status: TaskStatus =
            task.mark === " " ? "pending" : task.mark === "~" ? "in_progress" : "completed";
        const note = detailLine(lines, task, "note")?.text;
        const name = task.rest.replace(TASK_ID, "").replace(/\*\*/g, "").trim();
        return { title: name, status, ...(note && { note }) };
    });
    return { title, tasks, ...(findLevel(lines) !== undefined && { highRisk: true as const }) };
}

// The "- Risk level: high" line of the header, in either language.
function findLevel(lines: readonly string[]) {
    const marks = Object.values(WORDS).map((w) => `- ${w.level}: ${w.high}`.toLowerCase());
    const end = lines.findIndex((line) => line.startsWith("## "));
    const at = lines.slice(0, end < 0 ? lines.length : end).findIndex((line) => marks.includes(line.trim().toLowerCase()));
    return at < 0 ? undefined : at;
}

// The branch the task's one started from, if it has its own.
export function readBase(text: string) {
    const lines = text.split(/\r?\n/);
    const end = lines.findIndex((line) => line.startsWith("## "));
    const labels: string[] = Object.values(WORDS).map((w) => w.base);
    for (const line of lines.slice(0, end < 0 ? lines.length : end)) {
        const match = /^- ([^:]+):\s*(\S+)\s*$/.exec(line);
        if (match && labels.includes(match[1]!)) {
            return match[2];
        }
    }
    return undefined;
}

// Puts `added` at the end of a section, before its blank lines; creates the section if missing,
// before `before` or at the end.
function append(lines: string[], section: Section, added: string[], language: Language, before?: Section) {
    let range = findSection(lines, section);
    if (!range) {
        const next = before && findSection(lines, before);
        while (!next && lines.at(-1) === "") {
            lines.pop();
        }
        const at = next ? next.start - 1 : lines.length;
        const heading = [`## ${WORDS[language][section]}`, ""];
        // At the end of the file a blank line separates it from what is above.
        lines.splice(at, 0, ...(next ? heading : ["", ...heading]));
        const start = at + (next ? 1 : 2);
        range = { start, end: start + 1 };
    }
    let end = range.end;
    while (end > range.start && lines[end - 1]!.trim() === "") {
        end--;
    }
    // A blank line after the heading of an empty section.
    lines.splice(end, 0, ...(end === range.start ? ["", ...added] : added));
}

function setDetail(lines: string[], step: number, detail: "evidence" | "note", text: string, language: Language) {
    const task = findTasks(lines)[step - 1]!;
    const line = `  - ${WORDS[language][detail]}: ${oneLine(text)}`;
    const current = detailLine(lines, task, detail);
    if (current) {
        lines.splice(current.at, 1, line);
    } else {
        lines.splice(task.end, 0, line);
    }
}

// Fails without changing anything if a task does not exist, or if it is marked done without
// evidence: the model reads why.
export function changeDocument(text: string, changes: Changes, date: string) {
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = text.split(/\r?\n/);
    const language = languageOf(lines);
    // Ends with a single empty line, which is put back at the end.
    while (lines.at(-1) === "") {
        lines.pop();
    }

    const requirements = changes.requirements?.filter((r) => r.trim() !== "") ?? [];
    if (requirements.length > 0) {
        const range = findSection(lines, "specs");
        const have = range ? lines.slice(range.start, range.end).filter((l) => /^- /.test(l)).length : 0;
        append(lines, "specs", requirements.flatMap((r, i) => item(`- S${have + i + 1}. `, r)), language, "tasks");
    }

    const add = changes.add?.map(oneLine).filter((title) => title !== "") ?? [];
    if (add.length > 0) {
        const ids = findTasks(lines).map((t) => Number(TASK_ID.exec(t.rest)?.[1] ?? 0));
        const last = Math.max(ids.length, ...ids);
        append(lines, "tasks", add.map((title, i) => `- [ ] T${last + i + 1} — ${title}`), language, "risk");
    }

    for (const { step, status, evidence, note } of changes.updates ?? []) {
        const task = findTasks(lines)[step - 1];
        if (!task) {
            throw new Error(`There is no task ${step} in the document.`);
        }
        if (status === "completed" && !evidence?.trim() && !detailLine(lines, task, "evidence")) {
            throw new Error(
                `Task ${step} cannot be marked done without evidence: say in "evidence" what you ran and what happened.`,
            );
        }
        lines[task.at] = `- [${MARKS[status]}] ${task.rest}`;
        if (evidence?.trim()) {
            setDetail(lines, step, "evidence", evidence, language);
        }
        if (note?.trim()) {
            setDetail(lines, step, "note", note, language);
        }
    }

    if (changes.risk?.trim()) {
        const range = findSection(lines, "risk");
        if (range) {
            lines.splice(range.start, range.end - range.start, "", ...item("", changes.risk), "");
        } else {
            append(lines, "risk", item("", changes.risk), language, "log");
        }
    }

    if (changes.highRisk && findLevel(lines) === undefined) {
        const section = lines.findIndex((line) => line.startsWith("## "));
        let at = section < 0 ? lines.length : section;
        while (at > 0 && lines[at - 1]!.trim() === "") {
            at--;
        }
        lines.splice(at, 0, `- ${WORDS[language].level}: ${WORDS[language].high}`);
    }

    for (const entry of [changes.log, changes.unverified ? WORDS[language].unverified : undefined]) {
        if (entry?.trim()) {
            append(lines, "log", item(`- ${date}: `, entry), language);
        }
    }

    while (lines.at(-1) === "") {
        lines.pop();
    }
    return `${lines.join(eol)}${eol}`;
}
