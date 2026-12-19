import { useState } from 'react';
import { Check, Copy, Printer, ShieldAlert } from 'lucide-react';
import { Dialog } from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { LogoMark } from '@/src/components/ui/logo-mark';
import type { CodeCardPayload } from '@/src/types/domain';

export function CodeCardModal({
  payload,
  onClose,
}: {
  payload: CodeCardPayload | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!payload) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        `Store SOP Sign-In\nCompany: ${payload.companyName}\nName: ${payload.fullName}\nEmail: ${payload.email}\nCode: ${payload.code}`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback copy via code text only
      await navigator.clipboard.writeText(payload.code).catch(() => {});
      setCopied(true);
    }
  };

  return (
    <Dialog
      open={!!payload}
      onClose={onClose}
      title={payload.title}
      description="This code is shown once and cannot be viewed again."
    >
      <div
        id="printable-code-card"
        className="rounded-[14px] border border-[var(--border-line)] bg-[var(--bg-secondary)] p-5"
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-line)] pb-3">
          <LogoMark size="sm" />
          <div>
            <p className="font-display text-base font-semibold text-[var(--text-ink)]">
              {payload.companyName}
            </p>
            <p className="text-xs text-[var(--text-muted)]">Store SOP Sign-In Card</p>
          </div>
        </div>

        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[var(--text-muted)]">Full name</dt>
            <dd className="font-medium text-[var(--text-ink)]">{payload.fullName}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[var(--text-muted)]">Email</dt>
            <dd className="font-medium text-[var(--text-ink)] break-all">{payload.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-[var(--border-line)]">
            <dt className="font-medium text-[var(--text-ink)]">Sign-in code</dt>
            <dd className="font-display text-2xl font-semibold tracking-wider text-[#B36416] dark:text-[#F2BC4B] tabular-nums">
              {payload.code}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#D9822B]/35 bg-[#D9822B]/10 p-3 text-xs text-[var(--text-ink)]">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#D9822B] mt-0.5" />
        <p>
          Hand this card to the person directly or share privately. Do not post or text codes in
          public group chats.
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Print card
        </Button>
        <Button variant="secondary" onClick={handleCopy}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy details'}
        </Button>
        <Button variant="primary" onClick={onClose}>
          Done
        </Button>
      </div>
    </Dialog>
  );
}
