import { useState, type FormEvent } from 'react';
import { AlertCircle, Copy, Pencil, Plus, Power, X } from 'lucide-react';
import {
  FINANCIAL_PERIOD_PRESETS,
  REQUIREMENT_CATEGORIES,
  type RequirementCategory,
  type RequirementTemplateRecord,
} from '../../types/requirements';
import {
  apiCreateRequirementTemplate,
  apiUpdateRequirementTemplate,
} from '../../services/requirementsApi';

interface TemplateManagerModalProps {
  open: boolean;
  templates: RequirementTemplateRecord[];
  onClose: () => void;
  onTemplatesChanged: () => Promise<void> | void;
}

export function TemplateManagerModal({
  open,
  templates,
  onClose,
  onTemplatesChanged,
}: TemplateManagerModalProps) {
  const [editingTemplate, setEditingTemplate] = useState<RequirementTemplateRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<RequirementCategory>('GST');
  const [documentType, setDocumentType] = useState('');
  const [defaultFinancialPeriod, setDefaultFinancialPeriod] = useState('FY 2026-27');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const customTemplates = templates.filter((t) => !t.isSystem);
  const systemTemplates = templates.filter((t) => t.isSystem);

  const openBlank = () => {
    setError(null);
    setEditingTemplate(null);
    setName('');
    setCategory('GST');
    setDocumentType('');
    setDefaultFinancialPeriod('FY 2026-27');
    setDescription('');
    setInstructions('');
    setFormOpen(true);
  };

  const openCustomizeCopy = (tpl: RequirementTemplateRecord) => {
    setError(null);
    setEditingTemplate(null);
    setName(`${tpl.name} (Custom)`);
    setCategory(tpl.category);
    setDocumentType(tpl.documentType);
    setDefaultFinancialPeriod(tpl.defaultFinancialPeriod || 'FY 2026-27');
    setDescription(tpl.description);
    setInstructions(tpl.instructions);
    setFormOpen(true);
  };

  const openEditCustom = (tpl: RequirementTemplateRecord) => {
    setError(null);
    setEditingTemplate(tpl);
    setName(tpl.name);
    setCategory(tpl.category);
    setDocumentType(tpl.documentType);
    setDefaultFinancialPeriod(tpl.defaultFinancialPeriod || 'FY 2026-27');
    setDescription(tpl.description);
    setInstructions(tpl.instructions);
    setFormOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (editingTemplate) {
        await apiUpdateRequirementTemplate(editingTemplate.templateId, {
          name: name.trim(),
          category,
          documentType: documentType.trim() || name.trim(),
          defaultFinancialPeriod: defaultFinancialPeriod.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
        });
      } else {
        await apiCreateRequirementTemplate({
          name: name.trim(),
          category,
          documentType: documentType.trim() || name.trim(),
          defaultFinancialPeriod: defaultFinancialPeriod.trim(),
          description: description.trim(),
          instructions: instructions.trim(),
        });
      }
      setFormOpen(false);
      await onTemplatesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save template.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (tpl: RequirementTemplateRecord) => {
    setError(null);
    try {
      await apiUpdateRequirementTemplate(tpl.templateId, { active: !tpl.active });
      await onTemplatesChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update template status.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tpl-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-[780px] overflow-y-auto rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E4E9F0] pb-4">
          <div>
            <h2 id="tpl-modal-title" className="text-[18px] font-semibold text-[#0B1F3A]">
              Requirement Templates
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Reuse 12 predefined CA templates or maintain customized templates for your firm.
              Built-in templates remain immutable; customize a copy to adapt instructions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close templates modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {formOpen ? (
          <form onSubmit={handleSave} className="mt-5 space-y-4">
            <h3 className="text-[15px] font-semibold text-[#0B1F3A]">
              {editingTemplate ? 'Edit Custom Template' : 'New Firm Template'}
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="tpl-name" className="block text-[13px] font-medium text-[#334155]">
                  Template name *
                </label>
                <input
                  id="tpl-name"
                  type="text"
                  required
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                />
              </div>

              <div>
                <label htmlFor="tpl-category" className="block text-[13px] font-medium text-[#334155]">
                  Category *
                </label>
                <select
                  id="tpl-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as RequirementCategory)}
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px]"
                >
                  {REQUIREMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tpl-doctype" className="block text-[13px] font-medium text-[#334155]">
                  Document type *
                </label>
                <input
                  id="tpl-doctype"
                  type="text"
                  required
                  maxLength={120}
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="tpl-period" className="block text-[13px] font-medium text-[#334155]">
                  Default financial / assessment period
                </label>
                <input
                  id="tpl-period"
                  list="tpl-period-presets"
                  type="text"
                  maxLength={64}
                  value={defaultFinancialPeriod}
                  onChange={(e) => setDefaultFinancialPeriod(e.target.value)}
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                />
                <datalist id="tpl-period-presets">
                  {FINANCIAL_PERIOD_PRESETS.map((preset) => (
                    <option key={preset} value={preset} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="tpl-desc" className="block text-[13px] font-medium text-[#334155]">
                  Description
                </label>
                <textarea
                  id="tpl-desc"
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="tpl-instr" className="block text-[13px] font-medium text-[#334155]">
                  Default instructions
                </label>
                <textarea
                  id="tpl-instr"
                  rows={2}
                  maxLength={1500}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#E4E9F0] pt-4">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Template'}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                Firm Custom Templates ({customTemplates.length})
              </h3>
              <button
                type="button"
                onClick={openBlank}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3 text-[12px] font-medium text-white hover:bg-[#122E52]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Template
              </button>
            </div>

            {customTemplates.length === 0 ? (
              <div className="rounded-md border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-[13px] text-[#64748B]">
                No custom firm templates yet. Click <strong>New Template</strong> or customize a
                copy of any predefined template below.
              </div>
            ) : (
              <div className="divide-y divide-[#E4E9F0] rounded-md border border-[#E4E9F0]">
                {customTemplates.map((tpl) => (
                  <div
                    key={tpl.templateId}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${
                      tpl.active ? 'bg-white' : 'bg-[#F8FAFC] opacity-70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-[#0B1F3A]">
                        {tpl.name}
                        {!tpl.active && (
                          <span className="ml-2 rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                            Inactive
                          </span>
                        )}
                      </p>
                      <p className="text-[12px] text-[#64748B]">
                        {tpl.category} · {tpl.documentType}
                        {tpl.defaultFinancialPeriod ? ` · ${tpl.defaultFinancialPeriod}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditCustom(tpl)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(tpl)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
                      >
                        <Power className="h-3 w-3" aria-hidden="true" />
                        {tpl.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-[#475569]">
                Predefined CA Templates ({systemTemplates.length})
              </h3>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {systemTemplates.map((tpl) => (
                  <div
                    key={tpl.templateId}
                    className="flex flex-col justify-between rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div>
                      <p className="text-[13px] font-semibold text-[#0B1F3A]">{tpl.name}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#1C406D]">
                        {tpl.category} · {tpl.documentType}
                      </p>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#64748B]">
                        {tpl.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCustomizeCopy(tpl)}
                      className="mt-3 inline-flex h-8 w-fit items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Customize Copy
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
