import React, { useState } from 'react';
import { Camera, FileText } from 'lucide-react';
import { uploadCompletionPhoto } from '@/src/api/photos';
import { Dialog } from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { parseMonthlySchedule } from '@/src/lib/time';
import type { Task } from '@/src/types/domain';

export function CompletionDialog({
  task,
  companyId,
  userId,
  storeDate,
  onClose,
  onSubmit,
}: {
  task: Task | null;
  companyId: string;
  userId: string;
  storeDate: string;
  onClose: () => void;
  onSubmit: (payload: { note: string | null; photoPath: string | null }) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!task) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (task.requires_note && !note.trim()) {
      setError('A note is required to complete this task.');
      return;
    }
    if (task.requires_photo && !file) {
      setError('A photo is required to complete this task.');
      return;
    }

    setSubmitting(true);
    try {
      let photoPath: string | null = null;
      if (file) {
        photoPath = await uploadCompletionPhoto({
          companyId,
          userId,
          storeDate,
          file,
        });
      }
      await onSubmit({
        note: note.trim() || null,
        photoPath,
      });
      setNote('');
      setFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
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
        {task.requires_photo && (
          <div>
            <label
              htmlFor="completion-photo-input"
              className="flex items-center gap-2 text-sm font-medium text-[var(--text-ink)]"
            >
              <Camera className="h-4 w-4 text-[#E8A317]" />
              Photo proof (required)
            </label>
            <input
              id="completion-photo-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handleFileChange}
              className="mt-2 block w-full text-sm text-[var(--text-ink)] file:mr-3 file:min-h-[44px] file:rounded-[12px] file:border file:border-[var(--border-line)] file:bg-[var(--bg-secondary)] file:px-4 file:text-sm file:font-medium file:text-[var(--text-ink)] hover:file:bg-[var(--border-line)] cursor-pointer"
            />
            {previewUrl && (
              <img
                src={previewUrl}
                alt="Selected completion preview"
                className="mt-3 max-h-48 w-full rounded-[12px] object-cover border border-[var(--border-line)]"
              />
            )}
          </div>
        )}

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
