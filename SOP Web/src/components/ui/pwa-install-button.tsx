import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';
import { Button } from '@/src/components/ui/button';
import { Dialog } from '@/src/components/ui/dialog';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button variant="ghost" size="sm" onClick={install} aria-label="Install Store SOP app">
        <Download className="h-4 w-4" />
        <span className="hidden sm:inline">Install app</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          aria-label="How to install on iPhone or iPad"
        >
          <Smartphone className="h-4 w-4" />
          <span className="hidden sm:inline">Install</span>
        </Button>
        <Dialog
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Install Store SOP on iOS"
          description="Add Store SOP to your iPhone or iPad Home Screen for quick counter access."
        >
          <ol className="space-y-2 text-sm text-[var(--text-ink)] list-decimal list-inside">
            <li>Tap the Share button in Safari&apos;s toolbar.</li>
            <li>Scroll down and tap Add to Home Screen.</li>
            <li>Tap Add in the top corner.</li>
          </ol>
          <div className="mt-5 flex justify-end">
            <Button variant="primary" onClick={() => setShowIOSGuide(false)}>
              Got it
            </Button>
          </div>
        </Dialog>
      </>
    );
  }

  return null;
}
