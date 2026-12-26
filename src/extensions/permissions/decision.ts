import type { Mode } from "../../shared/mode.ts";

// What the agent wants to do, to decide whether it can.
export type Classroom =
    | "read"
    // Reading a file with secrets or passwords (.env, id_rsa…).
    | "secrets"
    | "edit"
    // Inside the project, but with secrets or able to run code (.git, .pi).
    | "editSensitive"
    // Outside the project, or where it could not be checked.
    | "editOutside"
    | "readCommand"
    | "command"
    // Names a file with secrets and is not read only.
    | "secretsCommand"
    | "dangerousCommand"
    // qode's task documents: starting a work asks on its own, and updating one only writes it.
    | "work"
    // From an MCP server or another extension: it is not known what it does.
    | "other";

export type Decision =
    | "allow"
    // Permission for the whole session is valid, and is offered.
    | "ask"
    | "always-ask"
    | "block";

const TABLE: Record<Classroom, Record<Mode, Decision>> = {
    read: { plan: "allow", manual: "allow", auto: "allow" },
    secrets: { plan: "always-ask", manual: "always-ask", auto: "always-ask" },
    edit: { plan: "block", manual: "ask", auto: "allow" },
    editSensitive: { plan: "block", manual: "always-ask", auto: "always-ask" },
    editOutside: { plan: "block", manual: "always-ask", auto: "always-ask" },
    readCommand: { plan: "allow", manual: "allow", auto: "allow" },
    command: { plan: "block", manual: "ask", auto: "ask" },
    secretsCommand: { plan: "block", manual: "always-ask", auto: "always-ask" },
    dangerousCommand: { plan: "block", manual: "always-ask", auto: "always-ask" },
    work: { plan: "block", manual: "allow", auto: "allow" },
    other: { plan: "always-ask", manual: "ask", auto: "ask" },
};

export function decide(classroom: Classroom, mode: Mode): Decision {
    return TABLE[classroom][mode];
}
