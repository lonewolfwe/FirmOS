import { CalendarClock } from 'lucide-react';
import { ModulePageLayout } from '../components/common/ModulePageLayout';

export function DeadlinesPage() {
  return (
    <ModulePageLayout
      title="Deadlines & Tasks"
      breadcrumbLabel="Deadlines & Tasks"
      description="Track statutory filing calendars, client-assigned tasks, priorities, status transitions, and overdue obligations across the firm."
      icon={CalendarClock}
      emptyStateTitle="No tasks synced to the calendar yet"
      emptyStateDescription="Full task creation, client assignment, status filtering, and automated overdue notifications will be connected in upcoming phases."
      sections={[
        {
          label: 'Statutory Calendar',
          detail: 'Upcoming GST, Direct Tax, Audit, and ROC compliance due dates.',
        },
        {
          label: 'Task Assignments',
          detail: 'Assign actionable tasks to client engagements with clear priority levels.',
        },
        {
          label: 'Overdue Monitoring',
          detail: 'Automatically flag approaching deadlines and missed deliverables.',
        },
      ]}
      plannedItems={[
        'Create, edit, and assign compliance tasks linked to specific clients',
        'Filter tasks by status, category, owner, and priority level',
        'Automatically detect overdue tasks using real ISO due dates',
        'Trigger in-app notifications for approaching and missed deadlines',
      ]}
    />
  );
}
