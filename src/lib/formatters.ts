import type { RequirementItem } from '../types/firmos';

export function getInitials(name: string): string {
  const cleaned = name.replace(/^(CA|Mr\.|Ms\.|Mrs\.)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function exportRequirementsCsv(items: RequirementItem[]): void {
  const headers = [
    'Client Code',
    'Client Name',
    'Engagement',
    'Requirement',
    'Category',
    'Assigned Staff',
    'Due Date',
    'Status',
  ];

  const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;

  const rows = items.map((item) =>
    [
      item.clientCode,
      item.clientName,
      item.engagement,
      item.requirementTitle,
      item.category,
      item.assignedTo,
      item.dueDate,
      item.status,
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'firmos-pending-requirements.csv');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
