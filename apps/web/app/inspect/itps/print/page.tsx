import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { PrintButton } from "./print-button";
import { PRINT_STATUS_LABEL, bannerLine, isPrintStatus } from "@/lib/itps/print-banner";
import { itpIdsForDiscipline, itpSearchClause } from "@/lib/itps/register-search";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { ITP_PHASES, ITP_PHASE_LABEL, normalizeItpPhase } from "@/lib/itps/phase";
import { T } from "@/components/domain/t";

const STATUS_LABEL = PRINT_STATUS_LABEL;

/**
 * R91 — the PDF half of "exportable ITP Register... to PDF and Excel" (the CSV/"Excel" half is
 * app/api/itps/export/route.ts). A dedicated print view rather than trying to make the paginated,
 * interactive register page itself printable — same filters, but every matching row on one page,
 * laid out for paper. The user's browser "Save as PDF" in the print dialog produces the actual PDF;
 * there's no per-ITP fixed layout to justify a new worker-rendered template for a register view.
 */
export default async function ItpRegisterPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ discipline?: string; project?: string; phase?: string; q?: string; status?: string }>;
}) {
  await requireSession();
  const { discipline: disciplineId, project: projectId, phase: phaseParam, q, status: statusParam } = await searchParams;
  const phase = phaseParam && (ITP_PHASES as readonly string[]).includes(phaseParam) ? normalizeItpPhase(phaseParam) : null;
  const supabase = await createSupabaseServerClient();

  let itpIdFilter: string[] | null = null;
  if (disciplineId) {
    itpIdFilter = await itpIdsForDiscipline(supabase, disciplineId);
  }

  const searchClause = await itpSearchClause(supabase, q ?? "");
  const buildQuery = () => {
  let query = supabase
    .from("itps")
    .select("itp_number, title, status, revision, phase, approved_at, updated_at, applicable_standard, projects(name, organizations(name))");

  if (itpIdFilter) {
    query = itpIdFilter.length === 0 ? query.eq("id", "00000000-0000-0000-0000-000000000000") : query.in("id", itpIdFilter);
  }
  if (projectId) query = query.eq("project_id", projectId);
  if (phase) query = query.eq("phase", phase);
  if (isPrintStatus(statusParam)) query = query.eq("status", statusParam);
  if (searchClause) query = query.or(searchClause);
  return query;
  };

  type PrintRow = {
    itp_number: string;
    title: string;
    status: string;
    revision: number;
    phase: string;
    approved_at: string | null;
    updated_at: string | null;
    applicable_standard: string | null;
    projects: { name: string; organizations: { name: string } | null } | null;
  };
  const itps = await fetchAll<PrintRow>((from, to) =>
    buildQuery().order("created_at", { ascending: false }).order("id").range(from, to).returns<PrintRow[]>()
  );

  return (
    <div>
      <div className="no-print flex items-center justify-between">
        <Link href="/inspect/itps" className="inline-flex min-h-11 items-center text-sm text-burgundy hover:underline">
          <T>← Back to ITP Register</T>
        </Link>
        <PrintButton />
      </div>

      <div className="print-area mt-6">
        <div className="mb-3 rounded border border-border px-3 py-2 text-sm text-ink" data-testid="print-banner">
          <p className="text-xs text-muted"><T>Revision · status · issue date (approval date, else last change) for every ITP below</T></p>
          <ul className="mt-1 space-y-0.5">
            {(itps ?? []).map((itp) => (
              <li key={itp.itp_number} className="doc-id">{bannerLine(itp)}</li>
            ))}
          </ul>
        </div>
        <h1 className="text-xl font-semibold text-ink"><T>ITP Register</T></h1>
        <p className="mt-1 text-xs text-muted"><T>Generated</T> {new Date().toLocaleString("en-GB")} · {itps?.length ?? 0} <T>ITPs</T></p>
        <div className="overflow-x-auto"><table className="mt-4 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-start text-xs uppercase text-muted">
              <th className="py-2 pe-3"><T>ITP Number</T></th>
              <th className="py-2 pe-3"><T>Title</T></th>
              <th className="py-2 pe-3"><T>Client</T></th>
              <th className="py-2 pe-3"><T>Project</T></th>
              <th className="py-2 pe-3"><T>Status</T></th>
              <th className="py-2 pe-3"><T>Phase</T></th>
              <th className="py-2 pe-3"><T>Rev</T></th>
              <th className="py-2 pe-3"><T>Applicable Standard</T></th>
            </tr>
          </thead>
          <tbody>
            {(itps ?? []).map((itp) => (
              <tr key={itp.itp_number} className="border-b border-border/50">
                <td className="doc-id py-2 pe-3">{itp.itp_number}</td>
                <td className="py-2 pe-3">{itp.title}</td>
                <td className="py-2 pe-3">{itp.projects?.organizations?.name ?? ""}</td>
                <td className="py-2 pe-3">{itp.projects?.name ?? ""}</td>
                <td className="py-2 pe-3">{STATUS_LABEL[itp.status] ?? itp.status}</td>
                <td className="py-2 pe-3">{ITP_PHASE_LABEL[normalizeItpPhase(itp.phase)]}</td>
                <td className="py-2 pe-3">{itp.revision}</td>
                <td className="py-2 pe-3">{itp.applicable_standard ?? ""}</td>
              </tr>
            ))}
            {(itps ?? []).length === 0 && (
              <tr>
                <td colSpan={8} className="py-4 text-center text-muted">
                  <T>No ITPs match the current filters.</T>
                </td>
              </tr>
            )}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}
