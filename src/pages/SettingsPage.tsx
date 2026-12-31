import { Settings } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function SettingsPage() {
  return (
    <ModulePageLayout
      title="Settings"
      breadcrumbLabel="Settings"
      description="Configure firm profile details, role-based access rules, verification policies, and notification preferences."
      icon={Settings}
      emptyStateTitle="Configuration modules pending backend setup"
      emptyStateDescription="Editable firm settings, authentication rules, and team role management will be enabled once authentication and database layers are integrated."
      sections={[
        {
          label: 'Firm Profile',
          detail: 'Practice name, FRN registration number, branch offices, and financial year.',
        },
        {
          label: 'Roles & Permissions',
          detail: 'Access policies distinguishing CA/Admin staff from isolated client accounts.',
        },
        {
          label: 'Verification & Alerts',
          detail: 'Rule-based verification thresholds and notification delivery preferences.',
        },
      ]}
      plannedItems={[
        'Manage CA/Admin and Client role-based access permissions',
        'Configure verification rules and mandatory extracted document fields',
        'Set reminder timing for upcoming deadlines and overdue requirements',
        'Control storage and practice profile configuration',
      ]}
    />
  );
}
