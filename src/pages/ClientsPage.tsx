import { Building2 } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function ClientsPage() {
  return (
    <ModulePageLayout
      title="Clients"
      breadcrumbLabel="Clients"
      description="Centralized entity directory for managing engagement scopes, GSTIN/PAN records, assigned services, and partner allocations."
      icon={Building2}
      emptyStateTitle="No client records loaded yet"
      emptyStateDescription="Client management, database persistence, and profile histories will be connected in upcoming phases. Return to Overview to inspect the current dashboard summary."
      sections={[
        {
          label: 'Entity Directory',
          detail: 'Master registry for Private Limited, LLP, Partnership, and individual engagements.',
        },
        {
          label: 'Service Assignments',
          detail: 'Map GST, Direct Tax, Audit, and ROC workstreams to each client account.',
        },
        {
          label: 'Document History',
          detail: 'Centralized trail of requested, uploaded, verified, and flagged client filings.',
        },
      ]}
      plannedItems={[
        'Add, edit, search, filter, and deactivate client entities',
        'View individual client profiles with email, phone, organization, and tax identifiers',
        'Assign compliance services and recurring document requirement sets',
        'Inspect client-specific document submission and verification history',
      ]}
    />
  );
}
