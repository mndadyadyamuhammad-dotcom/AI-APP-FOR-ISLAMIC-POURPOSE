import { useEffect, useState } from 'react';
import { isIos, isStandalone, onInstallAvailability, promptInstall } from '../lib/install';
import { SparkleIcon } from './Icons';

type Status = 'idle' | 'installing' | 'installed' | 'unavailable';

interface InstallButtonProps {
  className?: string;
  label?: string;
}

/**
 * One-tap install for the progressive web app. When the browser withholds the
 * install prompt (desktop Firefox, iOS Safari) it explains the manual route
 * instead of pretending installation happened.
 */
export function InstallButton({ className = 'btn btn--gold btn--large', label = 'Install Abumusa AI' }: InstallButtonProps) {
  const [available, setAvailable] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const installed = isStandalone();

  useEffect(() => onInstallAvailability(setAvailable), []);

  if (installed) {
    return (
      <p className="install-note install-note--ok">
        <SparkleIcon size={16} /> Abumusa AI is installed on this device.
      </p>
    );
  }

  const handleClick = async () => {
    setStatus('installing');
    const outcome = await promptInstall();
    if (outcome === 'unavailable') setStatus('unavailable');
    else if (outcome === 'accepted') setStatus('installed');
    else setStatus('idle');
  };

  return (
    <div className="install-cta">
      <button
        type="button"
        className={className}
        onClick={handleClick}
        disabled={status === 'installing'}
        aria-live="polite"
      >
        <SparkleIcon size={18} />
        {status === 'installing' ? 'Opening installer…' : status === 'installed' ? 'Installed — open from your home screen' : label}
      </button>

      {status === 'unavailable' && (
        <p className="install-note">
          {isIos()
            ? 'On iPhone and iPad: tap Share in Safari, then “Add to Home Screen”.'
            : 'This browser did not offer an install prompt. Open the page in Chrome or Edge, or use the browser menu → “Install app”.'}
        </p>
      )}

      {!available && status === 'idle' && !isIos() && (
        <p className="install-note">
          Chrome, Edge and Android browsers show a one-tap install; the button activates as soon as the browser allows it.
        </p>
      )}
    </div>
  );
}
