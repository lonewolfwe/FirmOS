import { CheckSquare } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function RequirementsPage() {
  return (
    <ModulePageLayout
      title="Requirements"
      breadcrumbLabel="Requirements"
      description="Manage recurring PBC checklists and ad-hoc client document requests linked to statutory services and due dates."
      icon={CheckSquare}
      emptyStateTitle="Requirement management workspace ready"
      emptyStateDescription="Full requirement templates, client workspace requests, and backend synchronization are scheduled for upcoming phases."
      sections={[
        {
          label: 'Checklists & Templates',
          detail: 'Reusable monthly and quarterly requirement sets for GST, TDS, and audit engagements.',
        },
        {
          label: 'Client Requests',
          detail: 'Assign specific document deliverables directly to each client workspace.',
        },
        {
          label: 'Follow-up Tracking',
          detail: 'Monitor pending, overdue, and submitted items with structured reminders.',
        },
      ]}
      plannedItems={[
        'Create and manage client-specific document requirement checklists',
        'Link requirements directly to uploaded documents and verification outcomes',
        'Replace freeform due dates with ISO dates and automated overdue checks',
        'Surface missing deliverables inside each client workspace',
      ]}
    />
  );
}
