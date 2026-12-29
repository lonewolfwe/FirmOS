import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { FilingCategory, RequirementItem } from '../../types/firmos';

interface NewRequestModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (item: RequirementItem) => void;
}

const SAMPLE_CLIENTS = [
  { name: 'Kaveri Precision Castings Pvt. Ltd.', code: 'KPC-019' },
  { name: 'Deccan Cold Chain Logistics LLP', code: 'DCL-042' },
  { name: 'Narmada Healthcare Systems', code: 'NHS-008' },
  { name: 'Sahyadri Textiles Exports', code: 'STE-114' },
  { name: 'Vindhya Infra Developers Ltd.', code: 'VID-031' },
  { name: 'Malabar Spice Ventures Pvt. Ltd.', code: 'MSV-077' },
];

export function NewRequestModal({ open, onClose, onCreate }: NewRequestModalProps) {
  const [clientName, setClientName] = useState(SAMPLE_CLIENTS[0].name);
  const [requirementTitle, setRequirementTitle] = useState('');
  const [category, setCategory] = useState<FilingCategory>('GST');
  const [assignedTo, setAssignedTo] = useState('Ananya Deshmukh');
  const [dueDate, setDueDate] = useState('06 Jan 2027');

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = requirementTitle.trim();
    if (!trimmed) return;

    const matchedClient =
      SAMPLE_CLIENTS.find((c) => c.name === clientName) ?? SAMPLE_CLIENTS[0];

    const newItem: RequirementItem = {
      id: `req-${Date.now()}`,
      clientName: matchedClient.name,
      clientCode: matchedClient.code,
      engagement: `${category} Compliance · FY 26–27`,
      requirementTitle: trimmed,
      category,
      assignedTo,
      dueDate: dueDate.trim() || '06 Jan 2027',
      dueSortOrder: 0,
      status: 'Awaiting upload',
    };

    onCreate(newItem);
    setRequirementTitle('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-request-title"
    >
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 bg-[#071527]/45 transition-opacity"
        aria-label="Close modal"
      />

      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full max-w-[480px] overflow-hidden rounded-lg border border-[#E4E9F0] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E4E9F0] px-6 py-4">
          <div>
            <h2
              id="new-request-title"
              className="text-[16px] font-semibold text-[#0B1F3A]"
            >
              New document request
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Adds a draft requirement to the dashboard queue
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F6F8FB] hover:text-[#0B1F3A]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5 text-[13px]">
          <div>
            <label htmlFor="req-client" className="block font-medium text-[#334155]">
              Client entity
            </label>
            <select
              id="req-client"
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[#0F172A] focus:border-[#0B1F3A] focus:outline-none"
            >
              {SAMPLE_CLIENTS.map((client) => (
                <option key={client.code} value={client.name}>
                  {client.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="req-title" className="block font-medium text-[#334155]">
              Document description
            </label>
            <input
              id="req-title"
              type="text"
              required
              value={requirementTitle}
              onChange={(event) => setRequirementTitle(event.target.value)}
              placeholder="e.g. Signed sales register for Dec 2026"
              className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="req-category" className="block font-medium text-[#334155]">
                Category
              </label>
              <select
                id="req-category"
                value={category}
                onChange={(event) => setCategory(event.target.value as FilingCategory)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[#0F172A] focus:border-[#0B1F3A] focus:outline-none"
              >
                <option value="GST">GST</option>
                <option value="Direct Tax">Direct Tax</option>
                <option value="Audit">Audit</option>
                <option value="ROC">ROC</option>
              </select>
            </div>

            <div>
              <label htmlFor="req-due" className="block font-medium text-[#334155]">
                Due date
              </label>
              <input
                id="req-due"
                type="text"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
                className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-[13px] text-[#0F172A] focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="req-owner" className="block font-medium text-[#334155]">
              Assigned staff member
            </label>
            <select
              id="req-owner"
              value={assignedTo}
              onChange={(event) => setAssignedTo(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[#0F172A] focus:border-[#0B1F3A] focus:outline-none"
            >
              <option value="Ananya Deshmukh">Ananya Deshmukh</option>
              <option value="Rohan Kulkarni">Rohan Kulkarni</option>
              <option value="Siddharth Nair">Siddharth Nair</option>
              <option value="Meera Iyer">Meera Iyer</option>
              <option value="Priya Subramanian">Priya Subramanian</option>
              <option value="Karthik Rao">Karthik Rao</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#E4E9F0] bg-[#F9FAFC] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-md bg-[#0B1F3A] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
          >
            Add request
          </button>
        </div>
      </form>
    </div>
  );
}
