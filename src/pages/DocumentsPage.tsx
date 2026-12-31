import { FolderOpen } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function DocumentsPage() {
  return (
    <ModulePageLayout
      title="Documents"
      breadcrumbLabel="Documents"
      description="Structured client-wise document vault supporting PDF, JPG, and PNG files with categorization, previews, and full status tracking."
      icon={FolderOpen}
      emptyStateTitle="No documents stored yet"
      emptyStateDescription="Secure file upload, download, storage validation, and OCR extraction pipelines will be wired in upcoming phases."
      sections={[
        {
          label: 'File Validation',
          detail: 'Supports PDF, JPG/JPEG, and PNG formats with server-side type and size enforcement.',
        },
        {
          label: 'Client Organization',
          detail: 'Folder taxonomy aligned to GST, Direct Tax, Statutory Audit, and ROC engagements.',
        },
        {
          label: 'Status Lifecycle',
          detail: 'Track every file through Pending, Received, Processing, Verified, Flagged, and Rejected.',
        },
      ]}
      plannedItems={[
        'Upload and download validated client files with inline document previews',
        'Organize documents by client entity, service category, and filing period',
        'Link OCR-extracted fields directly to each original source document',
        'Maintain secure access controls isolating each client workspace',
      ]}
    />
  );
}
