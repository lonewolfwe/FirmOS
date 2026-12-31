import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileImage,
  FileText,
  Search,
  UploadCloud,
} from 'lucide-react';
import type {
  RequirementStatus,
  WorkspaceRequirementItem,
} from '../../types/requirements';
import {
  formatDateTimeShort,
  formatFileSize,
  getShortFileTypeLabel,
  type DocumentRecord,
  type StorageConfigurationStatus,
} from '../../types/documents';
import {
  RequirementStatusBadge,
  formatIsoDate,
  isRequirementOverdue,
} from './RequirementStatusBadge';

type ChecklistTab = 'all' | 'pending' | 'received' | 'verified' | 'flagged';

interface ClientChecklistProps {
  items: WorkspaceRequirementItem[];
  documents: DocumentRecord[];
  storageStatus: StorageConfigurationStatus | null;
  loading: boolean;
  onUploadClick: (
    item: WorkspaceRequirementItem,
    replaceDoc?: DocumentRecord | null
  ) => void;
  onPreviewDoc: (doc: DocumentRecord) => void;
  onDownloadDoc: (doc: DocumentRecord) => void;
}

const TABS: Array<{ key: ChecklistTab; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'received', label: 'Received' },
  { key: 'verified', label: 'Verified' },
  { key: 'flagged', label: 'Flagged' },
];

export function ClientChecklist({
  items,
  documents,
  storageStatus,
  loading,
  onUploadClick,
  onPreviewDoc,
  onDownloadDoc,
}: ClientChecklistProps) {
  const [activeTab, setActiveTab] = useState<ChecklistTab>('all');
  const [search, setSearch] = useState('');
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  const docsByRequirement = useMemo(() => {
    const map = new Map<string, DocumentRecord[]>();
    for (const doc of documents) {
      if (!doc.requirementId) continue;
      const list = map.get(doc.requirementId) ?? [];
      list.push(doc);
      map.set(doc.requirementId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.version - a.version);
    }
    return map;
  }, [documents]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTab !== 'all') {
        if (activeTab === 'flagged') {
          if (item.status !== 'flagged' && item.status !== 'rejected') return false;
        } else if (item.status !== (activeTab as RequirementStatus)) {
          return false;
        }
      }
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.documentType.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.financialPeriod.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query)
      );
    });
  }, [items, activeTab, search]);

  const tabCount = (key: ChecklistTab) => {
    if (key === 'all') return items.length;
    if (key === 'flagged') {
      return items.filter((i) => i.status === 'flagged' || i.status === 'rejected').length;
    }
    return items.filter((i) => i.status === key).length;
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Filter document requirements"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-[13px] font-medium transition ${
                  active
                    ? 'bg-[#0B1F3A] text-white'
                    : 'border border-[#E4E9F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  {tabCount(tab.key)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search checklist…"
            className="h-9 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
          />
        </div>
      </div>

      {storageStatus && !storageStatus.ready && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[12px] text-[#92400E]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Document storage is not yet connected by your firm administrator. You can review your
            checklist and instructions now; file uploads will be enabled once private Supabase
            Storage is configured.
          </p>
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-10 text-center text-[13px] text-[#64748B]">
          Loading your document checklist…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-[#E4E9F0] bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-7 w-7 text-[#94A3B8]" aria-hidden="true" />
          <p className="mt-2 text-[14px] font-medium text-[#0B1F3A]">
            {items.length === 0
              ? 'No document requirements assigned yet'
              : 'No items match this filter'}
          </p>
          <p className="mt-1 text-[12px] text-[#64748B]">
            {items.length === 0
              ? 'Your CA firm will post your required documents here when an engagement starts.'
              : 'Try switching tabs or clearing your search query.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const overdue = isRequirementOverdue(item.dueDate, item.status);
            const reqDocs = docsByRequirement.get(item.requirementId) ?? [];
            const latestDoc = reqDocs.find((d) => d.isLatestVersion) ?? reqDocs[0] ?? null;
            const olderDocs = reqDocs.filter((d) => d.documentId !== latestDoc?.documentId);
            const showOlder = Boolean(expandedHistory[item.requirementId]);
            const canUpload = item.status !== 'verified';

            return (
              <article
                key={item.requirementId}
                className={`rounded-lg border bg-white p-5 transition ${
                  overdue ? 'border-[#FECACA]' : 'border-[#E4E9F0]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <RequirementStatusBadge status={item.status} />
                      <span className="font-mono text-[11px] font-medium text-[#1C406D]">
                        {item.category}
                      </span>
                      <span className="text-[#CBD5E1]" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {item.financialPeriod}
                      </span>
                    </div>
                    <h3 className="mt-2 text-[15px] font-semibold text-[#0B1F3A]">{item.title}</h3>
                    {item.description && (
                      <p className="mt-1 text-[13px] leading-relaxed text-[#475569]">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p
                      className={`inline-flex items-center gap-1.5 font-mono text-[12px] ${
                        overdue ? 'font-semibold text-[#B91C1C]' : 'text-[#334155]'
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      Due {formatIsoDate(item.dueDate)}
                    </p>
                    {overdue && (
                      <p className="-mt-1 text-[11px] font-semibold text-[#B91C1C]">Overdue</p>
                    )}
                    {canUpload ? (
                      <button
                        type="button"
                        onClick={() => onUploadClick(item, latestDoc)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3.5 text-[12px] font-medium text-white hover:bg-[#122E52]"
                      >
                        <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                        {latestDoc ? 'Upload Replacement' : 'Upload Document'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-medium text-[#166534]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Verified &amp; Locked
                      </span>
                    )}
                  </div>
                </div>

                {item.instructions && (
                  <div className="mt-3.5 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                      Instructions from your CA firm
                    </p>
                    <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[#334155]">
                      {item.instructions}
                    </p>
                  </div>
                )}

                {item.statusNote && (
                  <div className="mt-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5">
                    <p className="text-[11px] font-semibold text-[#92400E]">Status note</p>
                    <p className="mt-0.5 text-[12px] text-[#78350F]">{item.statusNote}</p>
                  </div>
                )}

                {/* Uploaded files section */}
                {latestDoc && (
                  <div className="mt-3.5 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                      Submitted Document{olderDocs.length > 0 ? 's' : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E4E9F0] bg-white px-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {latestDoc.mimeType === 'application/pdf' ? (
                          <FileText className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                        ) : (
                          <FileImage className="h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#0B1F3A]">
                            {latestDoc.originalFileName}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B]">
                            {getShortFileTypeLabel(latestDoc.mimeType)} ·{' '}
                            {formatFileSize(latestDoc.fileSize)} · v{latestDoc.version} · Submitted{' '}
                            {formatDateTimeShort(latestDoc.uploadedAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreviewDoc(latestDoc)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadDoc(latestDoc)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download
                        </button>
                      </div>
                    </div>

                    {olderDocs.length > 0 && (
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHistory((prev) => ({
                              ...prev,
                              [item.requirementId]: !prev[item.requirementId],
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#1C406D] hover:text-[#0B1F3A]"
                        >
                          {showOlder ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {showOlder ? 'Hide' : 'View'} {olderDocs.length} previous version
                          {olderDocs.length > 1 ? 's' : ''}
                        </button>

                        {showOlder && (
                          <div className="mt-2 space-y-1.5">
                            {olderDocs.map((old) => (
                              <div
                                key={old.documentId}
                                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-white/70 px-3 py-2 text-[12px]"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-[#475569]">
                                    v{old.version} · {old.originalFileName}
                                  </p>
                                  <p className="font-mono text-[11px] text-[#64748B]">
                                    {formatFileSize(old.fileSize)} · Submitted{' '}
                                    {formatDateTimeShort(old.uploadedAt)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onPreviewDoc(old)}
                                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#334155]"
                                  >
                                    Preview
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDownloadDoc(old)}
                                    className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-medium text-[#334155]"
                                  >
                                    Download
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
