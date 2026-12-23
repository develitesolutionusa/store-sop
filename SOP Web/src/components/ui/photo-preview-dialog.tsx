import { useEffect, useState } from 'react';
import { getSignedPhotoUrl } from '@/src/api/photos';
import { Dialog } from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { AppLoader } from '@/src/components/ui/loader';

export function PhotoPreviewDialog({
  photoPath,
  title,
  onClose,
}: {
  photoPath: string | null;
  title?: string;
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!photoPath) {
      setUrl(null);
      setError(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    getSignedPhotoUrl(photoPath)
      .then((signed) => {
        if (active) setUrl(signed);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load photo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [photoPath]);

  return (
    <Dialog
      open={!!photoPath}
      onClose={onClose}
      title={title || 'Completion photo'}
      maxWidthClass="max-w-2xl"
    >
      {loading && (
        <div className="flex h-64 items-center justify-center rounded-[12px] bg-[var(--bg-secondary)]">
          <AppLoader variant="ring" size={30} label="Loading photo..." />
        </div>
      )}
      {error && (
        <div className="rounded-[12px] border border-[#C0392B]/30 bg-[#C0392B]/10 p-4 text-sm text-[#C0392B]">
          {error}
        </div>
      )}
      {url && !loading && (
        <img
          src={url}
          alt={title || 'Task completion photo'}
          className="max-h-[65vh] w-full rounded-[12px] object-contain bg-[var(--bg-secondary)]"
        />
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}
