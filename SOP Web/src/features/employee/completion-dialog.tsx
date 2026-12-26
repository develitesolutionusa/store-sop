import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { Dialog } from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { parseMonthlySchedule } from '@/src/lib/time';
import type { Task } from '@/src/types/domain';

export function CompletionDialog({
  task,
  onClose,
  onSubmit,
}: {
  task: Task | null;
  onClose: () => void;
  onSubmit: (payload: { note: string | null }) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!task) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (task.requires_note && !note.trim()) {
      setError('A note is required to complete this task.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({ note: note.trim() || null });
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={!!task}
      onClose={onClose}
      title={`Complete: ${task.title}`}
      description={
        parseMonthlySchedule(task.instructions).cleanInstructions ||
        'Add the required details to mark this task done.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="completion-note-input"
            className="flex items-center gap-2 text-sm font-medium text-[var(--text-ink)]"
          >
            <FileText className="h-4 w-4 text-[#E8A317]" />
            Note {task.requires_note ? '(required)' : '(optional)'}
          </label>
          <textarea
            id="completion-note-input"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="e.g. Sanitizer at 200 ppm, fridge at 38°F"
            className="mt-1.5 w-full rounded-[12px] border border-[var(--border-line)] bg-[var(--bg-card)] p-3 text-sm text-[var(--text-ink)] focus-visible:outline-2 focus-visible:outline-[#E8A317]"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-[#C0392B]">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Mark done
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
