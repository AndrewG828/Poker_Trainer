import { useEffect, useRef, useState } from 'react';
import { Button, CheckIcon, CopyIcon, ShareIcon } from '@/ui/kit';
import { spelled } from './code';
import { canShare, copy, leadsNowhere, share } from './share';

/** How long the button says that it has worked. */
const DONE_MS = 2500;

interface InviteProps {
  readonly code: string;
  /** Null where there is no link. Friends then open the same page and enter the code. */
  readonly invitation: string | null;
}

/** The code to read out, and the quick way to send it. */
export function Invite({ code, invitation }: InviteProps) {
  const [step, setStep] = useState<'asked' | 'copied' | 'failed'>('asked');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const what = invitation ? 'link' : 'code';
  const toCopy = invitation ?? code;

  const send = async () => {
    if (canShare() && (await share(code, invitation))) return;
    const isCopied = await copy(toCopy);
    setStep(isCopied ? 'copied' : 'failed');
    clearTimeout(timer.current);
    if (isCopied) timer.current = window.setTimeout(() => setStep('asked'), DONE_MS);
  };

  const icon = step === 'copied' ? <CheckIcon size={18} /> : canShare() ? <ShareIcon size={18} /> : <CopyIcon size={18} />;
  return (
    <div className="fr-invite">
      <p className="fr-code num">
        <span aria-hidden="true">{code}</span>
        <span className="sr-only">Code of the table: {spelled(code)}</span>
      </p>
      {leadsNowhere(invitation) ? (
        <p className="fr-invite-how fr-warning">This address only works on this computer. Start the app with npm start to let other devices in.</p>
      ) : (
        <p className="fr-invite-how">{invitation ? 'Friends follow your link, or enter this code in the app.' : 'Friends open this page and enter the code.'}</p>
      )}
      {step === 'failed' ? (
        <label className="fr-by-hand">
          <span>Copy it by hand:</span>
          <input readOnly value={toCopy} onFocus={(e) => e.currentTarget.select()} />
        </label>
      ) : (
        <Button icon={icon} className="fr-send" onClick={() => void send()}>
          {step === 'copied' ? 'Copied' : `${canShare() ? 'Share' : 'Copy'} the ${what}`}
        </Button>
      )}
      <span className="sr-only" role="status">
        {step === 'copied' && `The ${what} is copied.`}
      </span>
    </div>
  );
}
