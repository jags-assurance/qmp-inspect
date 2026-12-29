/**
 * The step-by-step guide: what each process looks like, who does each step and which button comes next.
 * Pure data and rules. The page says where the record is now (<GuideMarker process step />); the strip in the app
 * shell (<WorkGuide />) turns that into "your turn" or "waiting for", and points at the button.
 */

import type { GuideDo } from "./clicks";

export type GuideRole = "admin" | "engineer" | "contractor" | "client" | "tpi";

export function guideRole(session: { isJagsStaff: boolean; grants: { role: string }[] }, isAdmin: boolean): GuideRole {
  if (session.isJagsStaff) return isAdmin ? "admin" : "engineer";
  if (session.grants.some((g) => g.role === "client")) return "client";
  if (session.grants.some((g) => /contractor/.test(g.role))) return "contractor";
  return "tpi";
}

export interface GuideAction {
  do: GuideDo;
  /** The `data-guide` name of the button or box, "name:x" for the form field called x, or another kind (see parseTarget). */
  target: string;
  /** What the label says after the verb. A button without one uses its own words, so the two always match. */
  label?: string;
  /** Only shown when nothing before it in the list is on the page. */
  fallback?: boolean;
  /** Only shown when something before it in the list is on the page, e.g. a save button that has nothing to save without its boxes. */
  after?: boolean;
}

export interface GuideStep {
  id: string;
  title: string;
  /** Who does it, in words. */
  who: string;
  roles: GuideRole[];
  /** What to do and what to fill in, when it is the reader's turn. */
  say: string;
  /** Every box to fill and button to press, in the order to do them. The ones on the page get numbered labels. */
  actions: GuideAction[];
}

export interface GuideProcess {
  title: string;
  steps: GuideStep[];
  /** Shown when every step is done. */
  done: string;
}

const STAFF: GuideRole[] = ["admin", "engineer"];

const PROCESSES = {
  itp: {
    title: "Inspection plan (ITP)",
    done: "Everything on this plan is approved and signed.",
    steps: [
      {
        id: "write",
        title: "Add the activities",
        who: "JAGS staff",
        roles: ["admin", "engineer", "contractor"],
        say: "Add each activity: what is checked, what is acceptable, and who signs. Hold stops the work until it is signed. Submit the plan when the list is complete.",
        actions: [
          { do: "press", target: "itp-first-item>itp-add-item" },
          { do: "fill", target: "itp-first-item>name:activity", label: "Activity" },
          { do: "fill", target: "itp-first-item>name:acceptance_criteria", label: "Acceptance criteria" },
          { do: "choose", target: "itp-first-item>itp-who-signs", label: "Who signs (Hold, Witness, Review)" },
          { do: "press", target: "itp-first-item>itp-save-item" },
          { do: "press", target: "itp-submit", fallback: true },
        ],
      },
      {
        id: "approve",
        title: "Review and approve",
        who: "The JAGS reviewer",
        roles: STAFF,
        say: "Read the activities and checklists. Tick the review box, then approve, or return it with a reason.",
        actions: [
          { do: "tick", target: "itp-review-ack", label: "I have read the checklists" },
          { do: "press", target: "itp-approve" },
        ],
      },
      {
        id: "accept",
        title: "Client accepts the plan",
        who: "The client",
        roles: ["client"],
        say: "Read the plan, tick the review box if it shows, then accept it.",
        actions: [
          { do: "tick", target: "itp-review-ack", label: "I have read the plan" },
          { do: "press", target: "itp-accept" },
        ],
      },
      {
        id: "notify",
        title: "Tell the parties",
        who: "JAGS staff",
        roles: STAFF,
        say: "Ask every party for its sign-off with one press. Each party is told what is waiting for it.",
        actions: [
          { do: "press", target: "itp-notify-all" },
        ],
      },
      {
        id: "sign",
        title: "Each party signs its own points",
        who: "The parties named on each activity",
        roles: ["admin", "engineer", "contractor", "client", "tpi"],
        say: "Open an activity that is waiting for you and press Sign off. You can only sign your own company's points.",
        actions: [
          { do: "press", target: "itp-activities", label: "This activity, to open it" },
          { do: "press", target: "signoff-sign" },
        ],
      },
    ],
  },
  inspection: {
    title: "Inspection",
    done: "This inspection is released. Nothing more to do here.",
    steps: [
      {
        id: "confirm",
        title: "Confirm the AI checklist",
        who: "JAGS staff",
        roles: STAFF,
        say: "Read each question. If they are right, confirm the checklist so the inspection can start.",
        actions: [
          { do: "press", target: "checklist-confirm" },
        ],
      },
      {
        id: "start",
        title: "Choose the location and start",
        who: "The Field Engineer or the contractor doing the work",
        roles: ["admin", "engineer", "contractor"],
        say: "Use your live location or pick a project location, then press Start inspection.",
        actions: [
          { do: "choose", target: "inspection-location", label: "Where you are" },
          { do: "press", target: "inspection-start" },
        ],
      },
      {
        id: "answer",
        title: "Answer every item and add evidence",
        who: "The person inspecting",
        roles: ["admin", "engineer", "contractor"],
        say: "Answer Yes, No or N/A on every item. A No needs a comment. Add at least one photo or document.",
        actions: [
          { do: "answer", target: "inspection-answer", label: "This item" },
          { do: "press", target: "inspection-next-item", fallback: true },
          { do: "add", target: "inspection-photo", label: "A photo or document" },
        ],
      },
      {
        id: "sign",
        title: "Sign and complete",
        who: "The person inspecting",
        roles: ["admin", "engineer", "contractor"],
        say: "Draw your signature and press Complete inspection. The record is locked after that.",
        actions: [
          { do: "fill", target: "name:signed_by_name", label: "Your name" },
          { do: "sign", target: "inspection-signature", label: "Draw your signature" },
          { do: "press", target: "inspection-complete" },
        ],
      },
      {
        id: "fix",
        title: "Fix the failure and inspect again",
        who: "The responsible contractor, then the Field Engineer",
        roles: ["admin", "engineer", "contractor"],
        say: "This inspection did not pass. Raise or work the NCR, close it, then run the checklist again as the next attempt.",
        actions: [
          { do: "press", target: "inspection-raise-ncr" },
        ],
      },
      {
        id: "irn",
        title: "Issue the release note (IRN)",
        who: "JAGS staff or the assigned party",
        roles: ["admin", "engineer", "contractor"],
        say: "The inspection passed. Issue the release note so the next work can go on. A second person can review the inspection first.",
        actions: [
          { do: "press", target: "irn-issue" },
        ],
      },
    ],
  },
  ncr: {
    title: "Non-conformance (NCR)",
    done: "This NCR is closed. Nothing more to do here.",
    steps: [
      {
        id: "assign",
        title: "Assign it and start",
        who: "JAGS staff or the person who raised it",
        roles: ["admin", "engineer", "contractor"],
        say: "Choose who fixes it and by when, then save.",
        actions: [
          { do: "choose", target: "name:assigned_to", label: "Who fixes it" },
          { do: "fill", target: "name:due_date", label: "Due date" },
          { do: "press", target: "ncr-save", after: true },
          { do: "press", target: "ncr-next" },
        ],
      },
      {
        id: "action",
        title: "Write the cause and the fix",
        who: "The person assigned",
        roles: ["admin", "engineer", "contractor"],
        say: "Fill in root cause, corrective action and preventive action, then press Save progress.",
        actions: [
          { do: "fill", target: "name:due_date", label: "Due date" },
          { do: "fill", target: "name:root_cause", label: "Root cause" },
          { do: "fill", target: "name:corrective_action", label: "Corrective action" },
          { do: "fill", target: "name:preventive_action", label: "Preventive action" },
          { do: "press", target: "ncr-save" },
        ],
      },
      {
        id: "evidence",
        title: "Attach evidence of the fix",
        who: "The person assigned",
        roles: ["admin", "engineer", "contractor"],
        say: "Add at least one photo or linked document that shows the fix.",
        actions: [
          { do: "add", target: "ncr-photo", label: "A photo of the fix" },
        ],
      },
      {
        id: "send",
        title: "Send for verification",
        who: "The person assigned",
        roles: ["admin", "engineer", "contractor"],
        say: "Everything needed is saved. Send it to JAGS to check.",
        actions: [
          { do: "press", target: "ncr-next" },
        ],
      },
      {
        id: "verify",
        title: "Verify and close",
        who: "A JAGS verifier",
        roles: STAFF,
        say: "Check the fix and the evidence. Fill in the verification box, then close it, or return it for rework.",
        actions: [
          { do: "fill", target: "ncr-verification", label: "What you checked" },
          { do: "press", target: "ncr-close" },
        ],
      },
    ],
  },
  punch: {
    title: "Punch items",
    done: "No open punch items. The punch list no longer holds up the Data Book.",
    steps: [
      {
        id: "resolve",
        title: "Fix the item and mark it resolved",
        who: "The responsible party",
        roles: ["admin", "engineer", "contractor"],
        say: "Open the item, write what was done, add a photo of the fix and resolve it.",
        actions: [
          { do: "press", target: "punch-open", label: "This item, to open it" },
          { do: "fill", target: "punch-note", label: "What was fixed" },
          { do: "add", target: "name:closing_photos", label: "A photo of the fix" },
          { do: "press", target: "punch-resolve" },
        ],
      },
      {
        id: "verify",
        title: "Check the fix and close it",
        who: "A JAGS Admin or a person allowed to close punch items",
        roles: STAFF,
        say: "Open an item that needs verification, check the evidence and close it, or send it back.",
        actions: [
          { do: "press", target: "punch-verify", label: "This item, to check it" },
          { do: "fill", target: "punch-check-note", label: "What you checked" },
          { do: "press", target: "punch-close" },
        ],
      },
    ],
  },
  databook: {
    title: "Data Book",
    done: "The Data Book is handed over and the client has confirmed it.",
    steps: [
      {
        id: "create",
        title: "Create the book",
        who: "JAGS staff",
        roles: STAFF,
        say: "Create the Data Book. It starts as a draft, so it is safe to do early.",
        actions: [
          { do: "fill", target: "databook-create-form>name:book_number", label: "Book number" },
          { do: "fill", target: "databook-create-form>name:title", label: "Title" },
          { do: "press", target: "databook-create" },
        ],
      },
      {
        id: "clear",
        title: "Clear the open checks",
        who: "JAGS staff",
        roles: STAFF,
        say: "Each red line says what is missing. Use its Fix button, then come back here.",
        actions: [
          { do: "press", target: "databook-fix", label: "Fix, for the first red line" },
        ],
      },
      {
        id: "finish",
        title: "Set the project to Completed",
        who: "A JAGS Admin",
        roles: ["admin"],
        say: "Everything else is ready. Open the project, choose Completed at the top, then come back here.",
        actions: [
          { do: "choose", target: "project-status", label: "Completed" },
          { do: "press", target: "databook-fix", label: "Fix, to open the project", fallback: true },
        ],
      },
      {
        id: "compile",
        title: "Compile the final book",
        who: "JAGS staff",
        roles: STAFF,
        say: "All checks pass. Compile the book: this locks it for issue.",
        actions: [
          { do: "press", target: "databook-compile" },
        ],
      },
      {
        id: "issue",
        title: "Print it and issue the handover",
        who: "JAGS staff",
        roles: STAFF,
        say: "Generate the PDF again now that the book is compiled, download it, then upload that copy here. A copy printed earlier is a draft and is refused.",
        actions: [
          { do: "choose", target: "name:package_file", label: "The PDF you printed after compiling" },
          { do: "press", target: "databook-issue" },
        ],
      },
      {
        id: "acknowledge",
        title: "Client confirms the handover",
        who: "The client",
        roles: ["client"],
        say: "Download the package, check it, then acknowledge receipt or reject it with a reason.",
        actions: [
          { do: "press", target: "databook-handover" },
          { do: "press", target: "handover-acknowledge" },
          { do: "fill", target: "name:received_by_name", label: "Your name" },
          { do: "fill", target: "name:received_by_company", label: "Your company" },
          { do: "sign", target: "handover-signature", label: "Draw your signature" },
          { do: "tick", target: "name:confirm", label: "I received the package" },
          { do: "press", target: "handover-confirm" },
        ],
      },
    ],
  },
  vault: {
    title: "Document",
    done: "This document is approved.",
    steps: [
      {
        id: "upload",
        title: "Add the document",
        who: "Anyone who may add documents to this folder",
        roles: ["admin", "engineer", "contractor", "client", "tpi"],
        say: "Choose the file and press Upload. Nothing else is required.",
        actions: [
          { do: "choose", target: "vault-choose", label: "The file" },
          { do: "fill", target: "name:title", label: "Title" },
          { do: "press", target: "vault-upload" },
        ],
      },
      {
        id: "approve",
        title: "Someone else approves it",
        who: "A JAGS reviewer or a named approver, not the person who uploaded it",
        roles: STAFF,
        say: "Open the document, check it, then approve it with a short comment.",
        actions: [
          { do: "press", target: "vault-approve" },
        ],
      },
    ],
  },
  newncr: {
    title: "New observation or NCR",
    done: "",
    steps: [
      {
        id: "fill",
        title: "Raise an observation or NCR",
        who: "Anyone on the project",
        roles: ["admin", "engineer", "contractor", "client", "tpi"],
        say: "Fill in the numbered boxes, then press the last button. Everything else is optional.",
        actions: [
          { do: "choose", target: "name:project_id", label: "Project" },
          { do: "choose", target: "ncr-severity", label: "How serious it is" },
          { do: "fill", target: "name:description", label: "What is wrong" },
          { do: "fill", target: "name:due_date", label: "Due date" },
          { do: "press", target: "ncr-raise" },
        ],
      },
    ],
  },
  newproject: {
    title: "New project",
    done: "",
    steps: [
      {
        id: "fill",
        title: "Set up the project",
        who: "JAGS staff",
        roles: STAFF,
        say: "Fill in the numbered boxes, then press the last button. Everything else is optional.",
        actions: [
          { do: "choose", target: "name:organization_id", label: "Client organisation" },
          { do: "fill", target: "name:project_number", label: "Project number" },
          { do: "fill", target: "name:name", label: "Project name" },
          { do: "press", target: "project-create" },
        ],
      },
    ],
  },
  newitp: {
    title: "New ITP",
    done: "",
    steps: [
      {
        id: "fill",
        title: "Create the inspection plan",
        who: "JAGS staff or an allowed party",
        roles: ["admin", "engineer", "contractor", "client"],
        say: "Fill in the numbered boxes, then press the last button. You add the activities on the next page.",
        actions: [
          { do: "choose", target: "name:master_template_id", label: "Master template" },
          { do: "choose", target: "name:project_id", label: "Project" },
          { do: "fill", target: "name:title", label: "Title" },
          { do: "press", target: "itp-create" },
          { do: "press", target: "itp-from-scratch", fallback: true },
        ],
      },
    ],
  },
} satisfies Record<string, GuideProcess>;

export type GuideProcessKey = keyof typeof PROCESSES;

export function getGuideProcess(key: string): GuideProcess | null {
  return Object.hasOwn(PROCESSES, key) ? PROCESSES[key as GuideProcessKey] : null;
}

export type GuideStepState = "done" | "now" | "later";
export interface GuideView {
  title: string;
  /** Null when every step is done. */
  current: (GuideStep & { yours: boolean }) | null;
  index: number;
  steps: { id: string; title: string; who: string; state: GuideStepState }[];
  done: string;
}

/** Null for an unknown process or step. `step` "done" means finished; `skip` hides steps that do not apply. */
export function guideView(processKey: string, stepId: string, role: GuideRole, skip: string[] = []): GuideView | null {
  const process = getGuideProcess(processKey);
  if (!process) return null;
  const steps = process.steps.filter((s) => !skip.includes(s.id));
  const index = stepId === "done" ? steps.length : steps.findIndex((s) => s.id === stepId);
  if (index < 0) return null;
  const step = steps[index];
  return {
    title: process.title,
    current: step ? { ...step, yours: step.roles.includes(role) } : null,
    index,
    steps: steps.map((s, i) => ({ id: s.id, title: s.title, who: s.who, state: i < index ? "done" : i === index ? "now" : "later" })),
    done: process.done,
  };
}

// ---- Where is this record now? One small rule per process, so the pages stay simple. ----------------------

export function itpGuideStep(i: { status: string; canAccept: boolean; toNotify: boolean; signoffsOpen: boolean }): string | null {
  if (i.status === "draft") return "write";
  if (i.status === "under_review") return "approve";
  if (i.status !== "approved" && i.status !== "client_accepted") return null;
  // Client acceptance does not hold up the rest, so only the person who can accept is sent there first.
  if (i.canAccept) return "accept";
  if (i.toNotify) return "notify";
  if (i.signoffsOpen) return "sign";
  return i.status === "approved" ? "accept" : "done";
}

/** Acceptance is still open but later steps are running: leave it out rather than tick it as done. */
export const itpGuideSkip = (status: string, step: string | null) => (status === "approved" && step !== "accept" ? ["accept"] : []);

export function checklistGuideStep(i: { needsConfirm: boolean; draft: boolean; allAnswered: boolean; hasEvidence: boolean }): string {
  if (i.needsConfirm) return "confirm";
  if (!i.draft) return "start";
  return i.allAnswered && i.hasEvidence ? "sign" : "answer";
}

export function inspectionGuideStep(i: { result: string | null; released: boolean }): string {
  if (!i.result) return "answer";
  if (i.released) return "done";
  return i.result === "fail" ? "fix" : "irn";
}

export function ncrGuideStep(i: { status: string; assigned: boolean; actionSaved: boolean; evidence: number }): string {
  if (i.status === "closed") return "done";
  if (i.status === "pending_verification") return "verify";
  if (!i.assigned || i.status === "open") return "assign";
  if (!i.actionSaved) return "action";
  return i.evidence > 0 ? "send" : "evidence";
}

export function punchGuideStep(i: { open: number; resolved: number }, role: GuideRole): string {
  // Staff check fixes first: somebody is waiting for them.
  if (i.resolved > 0 && (STAFF.includes(role) || i.open === 0)) return "verify";
  return i.open > 0 ? "resolve" : "done";
}

export function databookGuideStep(i: { status: string | null; gatesPass: boolean; acknowledged: boolean; onlyStatusLeft?: boolean }): string {
  if (!i.status) return "create";
  if (i.status === "draft") return i.gatesPass ? "compile" : i.onlyStatusLeft ? "finish" : "clear";
  if (i.status === "compiled") return "issue";
  return i.acknowledged ? "done" : "acknowledge";
}
