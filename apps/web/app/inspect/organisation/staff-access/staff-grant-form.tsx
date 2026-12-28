"use client";

import { useState } from "react";
import { useActionState } from "@/lib/hooks/use-action-state";
import { addStaffGrantAction, type StaffAccessState } from "@/lib/staff-access/actions";
import { FormField } from "@/components/ui/form-field";
import { Tx } from "@/components/domain/tx";
import { useTranslate } from "@/lib/i18n/locale-context";
import { Button } from "@/components/ui/button";
import { useKeepFormValues } from "@/lib/hooks/use-keep-form-values";

const initialState: StaffAccessState = { error: null };

export interface StaffOption {
  id: string;
  full_name: string;
  email: string;
}

export interface OrgOption {
  id: string;
  name: string;
}

export interface ProjectOption {
  id: string;
  name: string;
  organization_id: string;
}

export function StaffGrantForm({
  staff,
  organizations,
  projects,
}: {
  staff: StaffOption[];
  organizations: OrgOption[];
  projects: ProjectOption[];
}) {
  const tl = useTranslate();
  const [state, formAction, pending] = useActionState(addStaffGrantAction, initialState);
  const keepValuesSubmit = useKeepFormValues(state, formAction);
  const [scopeType, setScopeType] = useState<"global" | "organization" | "project">("global");
  const [organizationId, setOrganizationId] = useState("");

  const projectsInOrg = projects.filter((p) => p.organization_id === organizationId);

  return (
    <form onSubmit={keepValuesSubmit} className="mt-4 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-off-white p-4">
      <div>
        <FormField required label="Staff member">
          <select
          name="staff_user_id"
          required
          className="mt-1 w-56 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        >
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.full_name} ({s.email})
            </option>
          ))}
        </select>
        </FormField>
      </div>

      <div>
        <FormField label="Scope">
          <select
          name="scope_type"
          value={scopeType}
          onChange={(e) => setScopeType(e.target.value as typeof scopeType)}
          className="mt-1 w-36 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        >
          <option value="global"><Tx>Global (every client)</Tx></option>
          <option value="organization"><Tx>One organisation</Tx></option>
          <option value="project"><Tx>One project</Tx></option>
        </select>
        </FormField>
      </div>

      {(scopeType === "organization" || scopeType === "project") && (
        <div>
          <FormField required label="Organisation">
            <select
            name="organization_id"
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
            required
            className="mt-1 w-48 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          >
            <option value=""><Tx>— choose —</Tx></option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          </FormField>
        </div>
      )}

      {scopeType === "project" && (
        <div>
          <FormField required label="Project">
            <select
            name="project_id"
            required
            disabled={!organizationId}
            className="mt-1 w-48 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy disabled:opacity-50"
          >
            <option value=""><Tx>— choose —</Tx></option>
            {projectsInOrg.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          </FormField>
        </div>
      )}

      <div>
        <FormField required label="Role label">
          <input aria-label={tl("jags_inspector")}
          name="role"
          required
          placeholder={tl("jags_inspector")}
          defaultValue="jags_inspector"
          className="mt-1 w-40 rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
        />
        </FormField>
      </div>

      {scopeType !== "global" && (
        <div className="w-full">
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" name="seat_override" /> <Tx>Override seat limit if this organisation is full (audited)</Tx>
          </label>
          <input aria-label={tl("Reason for the override (required if ticked)")}
            name="seat_override_reason"
            placeholder={tl("Reason for the override (required if ticked)")}
            className="mt-1 w-full max-w-md rounded-md border border-border bg-surface px-2 py-1.5 text-sm outline-none focus:border-burgundy"
          />
        </div>
      )}

      <Button
        type="submit"
        disabled={pending}
        
      >
        {pending ? "Adding…" : "+ Add grant"}
      </Button>

      {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
    </form>
  );
}
