import { Sparkles } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function AssistantPage() {
  return (
    <ModulePageLayout
      title="AI Assistant"
      breadcrumbLabel="AI Assistant"
      description="Natural-language practice assistant powered by server-side Gemini integration grounded strictly in authorized firm records."
      icon={Sparkles}
      emptyStateTitle="AI Assistant is not connected yet"
      emptyStateDescription="No AI queries are active in this phase. Once the backend and authorized data layer are configured, Gemini will answer questions using real firm records only."
      sections={[
        {
          label: 'Pending & Missing Docs',
          detail: 'Ask which clients have pending or missing submissions for any active service.',
        },
        {
          label: 'Deadlines & Flags',
          detail: 'Query approaching statutory deadlines, overdue tasks, and flagged documents.',
        },
        {
          label: 'Authorized Access Only',
          detail: 'API keys stay server-side and prompts only receive role-authorized data.',
        },
      ]}
      plannedItems={[
        'Connect server-side @google/genai endpoint using GEMINI_API_KEY',
        'Retrieve strictly authorized client, document, and task records per query',
        'Answer natural-language questions without inventing placeholder facts',
        'Provide clear fallback states whenever the AI service is unavailable',
      ]}
    />
  );
}
