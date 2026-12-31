import { DockButton } from './DockButton';
import { useGuard, type Guard } from './guard';
import { MainRow } from './MainRow';
import { useCommands } from './useCommands';

interface ComeBackProps {
  readonly guard: Guard;
  readonly className?: string;
  readonly onBack: (() => void) | undefined;
}

/** Tells the others that the player is there again. */
export function ComeBack({ guard, className, onBack }: ComeBackProps) {
  return (
    <DockButton size="lg" variant="primary" className={className} detail="You let a turn pass" shortcut="Space" guard={guard} onPress={() => onBack?.()}>
      I’m back
    </DockButton>
  );
}

/** The hand goes on, and the dealer checks and folds for the player. */
export function AwayPanel({ status, onBack }: Pick<ComeBackProps, 'onBack'> & { readonly status: string }) {
  const guard = useGuard();
  useCommands(({ do: command }, pressedAt) => {
    if (command !== 'next' || !guard.lets(pressedAt)) return false;
    onBack?.();
    return true;
  });
  return (
    <>
      <div className="dock-row dock-status">
        <p>{status}</p>
      </div>
      <MainRow label="What next">
        <ComeBack guard={guard} className="dock-wide" onBack={onBack} />
      </MainRow>
    </>
  );
}
