import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="min-h-[44px] px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold bg-[#18191C] text-white dark:bg-[#F3F4F6] dark:text-[#0B0C0E] hover:opacity-90 active:scale-[0.98] transition whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold border border-black/12 dark:border-white/15 text-[#18191C] dark:text-[#F3F4F6] hover:bg-black/5 dark:hover:bg-white/10 transition whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#F8F7F4] dark:bg-[#15171C] border border-black/10 dark:border-white/10 p-6 shadow-2xl text-[#18191C] dark:text-[#F3F4F6]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 id="ios-install-title" className="text-base font-semibold">
                  Install Cadence on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-[#4B4D52] dark:text-[#B4BAC5] leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#18191C] dark:text-white">1.</span>
                  <span>
                    Tap the <Share className="inline w-4 h-4 mx-0.5 align-text-bottom" />{' '}
                    <strong className="text-[#18191C] dark:text-white">Share</strong> button in your
                    Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#18191C] dark:text-white">2.</span>
                  <span>
                    Scroll down and select{' '}
                    <strong className="text-[#18191C] dark:text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-semibold text-[#18191C] dark:text-white">3.</span>
                  <span>Launch Cadence from your home screen for full-screen offline use.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#18191C] dark:bg-[#F3F4F6] text-white dark:text-[#0B0C0E] text-sm font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
