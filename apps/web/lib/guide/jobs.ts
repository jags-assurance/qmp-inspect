/**
 * Every process in the order a project needs it, for the guide's "What do you want to do?" list. The steps come from
 * processes.ts and pages.ts, the same lists the labels on the pages use.
 */

import type { JourneyStep } from "@/lib/journey/steps";
import { PAGE_GUIDES, pageHref } from "./pages";
import { getGuideProcess, type GuideAction, type GuideProcessKey, type GuideRole } from "./processes";

export interface JobStep {
  id: string;
  title: string;
  who: string;
  roles: GuideRole[];
  say: string;
  actions: GuideAction[];
  href?: string;
}

export interface GuideJob {
  key: string;
  /** The process, in everyday words. */
  name: string;
  why: string;
  /** Where it starts. */
  href: string;
  open: string;
  steps: JobStep[];
  done: string;
  /** Steps of the Workflow page (lib/journey/steps.ts) that tell if this is finished. */
  journey: string[];
}

const fromProcess = (key: GuideProcessKey): Pick<GuideJob, "steps" | "done"> => {
  const p = getGuideProcess(key)!;
  return { steps: p.steps, done: p.done };
};

/** A step that is one page of its own. */
function fromPage(id: string, who: string, roles: GuideRole[]): JobStep {
  const g = PAGE_GUIDES.find((x) => x.id === id)!;
  return { id: g.id, title: g.title, who, roles, say: g.say, actions: g.actions, href: pageHref(g) ?? undefined };
}

export const GUIDE_JOBS: GuideJob[] = [
  {
    key: "client",
    name: "Set up a new client",
    why: "The client company comes first. Projects, people and numbers all belong to it.",
    href: "/inspect/settings?section=clients",
    open: "Client Organisations",
    steps: [
      fromPage("settings-clients", "JAGS Admin", ["admin"]),
      fromPage("settings-numbering", "JAGS Admin", ["admin"]),
      fromPage("settings-staff-access", "JAGS Admin", ["admin"]),
      fromPage("settings-teams", "JAGS Admin, only if you use teams", ["admin"]),
    ],
    done: "The client is in the list, its numbers are set and your team can open it.",
    journey: ["org", "rules", "people"],
  },
  { key: "newproject", name: "Set up a project", why: "Each job for a client is one project.", href: "/inspect/projects/new", open: "New project", ...fromProcess("newproject"), done: "The project is in your project list.", journey: ["project"] },
  {
    key: "companies",
    name: "Add the companies and their logins",
    why: "Each company signs only its own points, so all must be added before the plan is written.",
    href: "/inspect/projects",
    open: "Projects",
    steps: [
      {
        id: "add",
        title: "Add each company to the project",
        who: "JAGS Admin",
        roles: ["admin"],
        say: "Open the project and add the client, the main contractor, each subcontractor and the TPI or lab, one at a time.",
        actions: [
          { do: "choose", target: "name:party_type", label: "What the company does" },
          { do: "fill", target: "name:name", label: "Company name" },
          { do: "fill", target: "name:contact_name", label: "Contact person" },
          { do: "fill", target: "name:contact_email", label: "Their email, used to log in" },
          { do: "press", target: "text:+ Add party" },
        ],
      },
      {
        id: "members",
        title: "Add more people to a company",
        who: "JAGS Admin",
        roles: ["admin"],
        say: "Only when a company has more than one person who needs a login.",
        actions: [{ do: "press", target: "text:Members" }],
      },
    ],
    done: "Every company is on the project and has a login.",
    journey: ["parties"],
  },
  { key: "vault", name: "Add and approve documents", why: "The drawings and specifications that the work is checked against.", href: "/inspect/vault", open: "Document Vault", ...fromProcess("vault"), done: "The documents are in the vault and approved.", journey: ["vault"] },
  {
    key: "registers",
    name: "Record instruments, welders and materials",
    why: "The Data Book checks that their certificates are in date.",
    href: "/inspect/projects",
    open: "Projects, then Registers",
    steps: [fromPage("registers", "JAGS staff or the contractor", ["admin", "engineer", "contractor"])],
    done: "Every instrument, welder and material has an entry that is in date.",
    journey: ["registers", "certs"],
  },
  { key: "newitp", name: "Make an inspection plan (ITP)", why: "The plan says what is checked, against what, and who signs.", href: "/inspect/itps/new", open: "New ITP", ...fromProcess("newitp"), done: "The plan is made, as a draft.", journey: ["itp"] },
  { key: "itp", name: "Get the plan approved and signed", why: "No inspection starts until the plan is approved.", href: "/inspect/itps", open: "ITPs", ...fromProcess("itp"), journey: ["itp-ready", "approve", "accept", "signoff", "signoff-mine"] },
  { key: "inspection", name: "Do an inspection", why: "The check on site, with answers, photos and a signature.", href: "/inspect/start-work", open: "Start work", ...fromProcess("inspection"), journey: ["inspect", "drafts", "irn", "results"] },
  { key: "newncr", name: "Report a problem", why: "Anyone who sees something wrong writes it down here. Do it at any time.", href: "/inspect/ncrs/new", open: "New NCR", ...fromProcess("newncr"), done: "It is in the NCR or observation list with its own number.", journey: [] },
  { key: "ncr", name: "Fix a problem and close it (NCR)", why: "The cause, the fix and the proof, checked by a second person.", href: "/inspect/ncrs", open: "NCRs", ...fromProcess("ncr"), journey: ["problems", "ncr"] },
  { key: "punch", name: "Clear the punch list", why: "Small items left to finish. Open ones hold up the Data Book.", href: "/inspect/projects", open: "Projects, then Punch List", ...fromProcess("punch"), journey: ["problems"] },
  { key: "databook", name: "Make the Data Book and hand it over", why: "The final file for the client, with every record in it.", href: "/inspect/reports-documents", open: "Reports & Documents", ...fromProcess("databook"), journey: ["databook", "compile", "handover", "handover-view"] },
  {
    key: "reporting",
    name: "Send a weekly or monthly report",
    why: "Keeps the client informed. Do it at any time while the project runs.",
    href: "/inspect/settings?section=reporting",
    open: "Reporting",
    steps: [fromPage("settings-reporting", "JAGS Admin", ["admin"]), fromPage("project-reports", "Anyone on the project", ["admin", "engineer", "contractor", "client", "tpi"])],
    done: "The report is in the project's list of reports.",
    journey: [],
  },
];

export const GUIDE_ROLES: { key: GuideRole; label: string; part: string }[] = [
  { key: "admin", label: "JAGS Admin", part: "Sets up the project and the people, approves the plans, checks the fixes and hands over the Data Book." },
  { key: "engineer", label: "Field Engineer", part: "Writes the plans, does the inspections on site, reports problems and issues the release notes." },
  { key: "contractor", label: "Contractor", part: "Does the work, inspects it, signs its own points and fixes the problems it is given." },
  { key: "client", label: "Client", part: "Reads and accepts the plans, signs its own points and confirms the handover." },
  { key: "tpi", label: "TPI / Lab", part: "Checks the work independently and signs its own points." },
];

export type JobState = "done" | "next" | "todo" | null;
export type JobView = GuideJob & { yours: number; /** Null when the app cannot tell, or for a job done at any time. */ state: JobState; notes: string[] };

/** Every process, with how many steps belong to this role and, given the project's real progress, where each one stands. */
export function jobsFor(role: GuideRole, progress: Pick<JourneyStep, "key" | "state" | "optional" | "note">[] = []): JobView[] {
  let nextTaken = false;
  return GUIDE_JOBS.map((job) => {
    const known = progress.filter((s) => job.journey.includes(s.key));
    const needed = known.some((s) => !s.optional) ? known.filter((s) => !s.optional) : known;
    let state: JobState = null;
    if (known.length > 0) {
      state = needed.every((s) => s.state === "done") ? "done" : "todo";
      if (!nextTaken && known.some((s) => s.state === "next")) {
        state = "next";
        nextTaken = true;
      }
    }
    return { ...job, yours: job.steps.filter((s) => s.roles.includes(role)).length, state, notes: known.map((s) => s.note).filter((n): n is string => !!n) };
  });
}

/** The process to show first: the one asked for, else the next one to do, else the first with a step for this role. */
export function openingJob(jobs: JobView[], asked: unknown): JobView {
  return jobs.find((j) => j.key === asked) ?? jobs.find((j) => j.state === "next") ?? jobs.find((j) => j.yours > 0) ?? jobs[0];
}

