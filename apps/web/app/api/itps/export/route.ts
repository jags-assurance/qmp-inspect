import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ITP_PHASES, ITP_PHASE_LABEL, normalizeItpPhase } from "@/lib/itps/phase";
import { itpIdsForDiscipline, itpSearchClause } from "@/lib/itps/register-search";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { sharedRateLimitResponse } from "@/lib/api/rate-limit";

/**
 * R91 — "exportable ITP Register... filterable and exportable to PDF and Excel." This is the
 * Excel half: a real .xlsx workbook (via exceljs, the same library every other export in this
 * codebase already uses — see lib/checklist-library/xlsx.ts and
 * app/api/itps/[id]/export-xlsx/route.ts) of every row matching the register's CURRENT filters —
 * not just the current page, since a register export exists precisely so someone can take the full
 * filtered list off-platform. Mirrors the exact filter logic in app/inspect/itps/page.tsx so "what
 * you see is what you export." RLS on `itps` applies identically to this query, so a user can never
 * export more than the register itself would show them.
 */
export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  const limited = await sharedRateLimitResponse("export", user.id, request);
  if (limited) return limited;

  const url = new URL(request.url);
  const disciplineId = url.searchParams.get("discipline") ?? "";
  const projectId = url.searchParams.get("project") ?? "";
  const phaseParam = url.searchParams.get("phase") ?? "";
  const phase = phaseParam && (ITP_PHASES as readonly string[]).includes(phaseParam) ? normalizeItpPhase(phaseParam) : null;
  const q = (url.searchParams.get("q") ?? "");

  let itpIdFilter: string[] | null = null;
  if (disciplineId) {
    itpIdFilter = await itpIdsForDiscipline(supabase, disciplineId);
  }

  const searchClause = await itpSearchClause(supabase, q);
  const buildQuery = () => {
  let query = supabase
    .from("itps")
    .select("itp_number, title, status, revision, phase, applicable_standard, projects(name, organizations(name))");

  if (itpIdFilter) {
    query = itpIdFilter.length === 0 ? query.eq("id", "00000000-0000-0000-0000-000000000000") : query.in("id", itpIdFilter);
  }
  if (projectId) query = query.eq("project_id", projectId);
  if (phase) query = query.eq("phase", phase);
  const st = url.searchParams.get("status") ?? "";
  if (["draft", "under_review", "approved", "client_accepted"].includes(st)) query = query.eq("status", st);
  if (searchClause) query = query.or(searchClause);
  return query;
  };

  type ExportRow = {
    itp_number: string;
    title: string;
    status: string;
    revision: number;
    phase: string;
    applicable_standard: string | null;
    projects: { name: string; organizations: { name: string } | null } | null;
  };
  let itps: ExportRow[];
  try {
    itps = await fetchAll<ExportRow>((from, to) =>
      buildQuery().order("created_at", { ascending: false }).order("id").range(from, to).returns<ExportRow[]>()
    );
  } catch (err) {
    console.error("[itps] export failed:", err);
    return NextResponse.json({ error: "Could not export the register." }, { status: 500 });
  }

  const STATUS_LABEL: Record<string, string> = {
    draft: "Draft",
    under_review: "Under review",
    approved: "Approved",
    client_accepted: "Client accepted",
  };

  const header = ["ITP Number", "Title", "Client", "Project", "Status", "Phase", "Revision", "Applicable Standard"];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "JAGS QMP";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("ITP Register");
  const headerRow = sheet.addRow(header);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E5E5" } };
  });

  // Neutralise spreadsheet formula injection in free-text cells.
  const safe = (v: string) => (/^[=+\-@]/.test(v) ? `'${v}` : v);
  for (const itp of itps ?? []) {
    sheet.addRow([
      safe(itp.itp_number),
      safe(itp.title),
      safe(itp.projects?.organizations?.name ?? ""),
      safe(itp.projects?.name ?? ""),
      STATUS_LABEL[itp.status] ?? itp.status,
      ITP_PHASE_LABEL[normalizeItpPhase(itp.phase)],
      itp.revision,
      safe(itp.applicable_standard ?? ""),
    ]);
  }

  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = "A1:H1";
  sheet.columns = [
    { width: 16 },
    { width: 40 },
    { width: 24 },
    { width: 28 },
    { width: 16 },
    { width: 14 },
    { width: 10 },
    { width: 24 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(Buffer.from(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="itp-register-${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  });
}
