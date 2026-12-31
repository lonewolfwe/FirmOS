import { FileCheck2 } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function VerificationPage() {
  return (
    <ModulePageLayout
      title="Verification"
      breadcrumbLabel="Verification"
      description="OCR review queue and configurable rule-based verification checks with explicit Chartered Accountant approval and rejection controls."
      icon={FileCheck2}
      emptyStateTitle="No verification records awaiting review"
      emptyStateDescription="Backend OCR processing, automated discrepancy rules, and CA sign-off workflows will be enabled in upcoming phases."
      sections={[
        {
          label: 'OCR Field Extraction',
          detail: 'Review extracted names, dates, PAN, GSTIN, invoice numbers, and amounts.',
        },
        {
          label: 'Rule-Based Checks',
          detail: 'Validate mandatory fields, date validity, and consistency with client master records.',
        },
        {
          label: 'Professional Sign-Off',
          detail: 'All final approve, flag, and reject decisions remain under CA control.',
        },
      ]}
      plannedItems={[
        'Display extracted OCR values alongside the original uploaded document',
        'Allow manual correction of extracted fields before verification sign-off',
        'Highlight missing fields, date anomalies, and client-detail discrepancies',
        'Record explicit CA approve, flag, or reject decisions with audit reasons',
      ]}
    />
  );
}
