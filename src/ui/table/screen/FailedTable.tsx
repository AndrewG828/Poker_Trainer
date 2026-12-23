import { session } from '@/game/app';
import { Button, EmptyState, navigate, WarningIcon } from '@/ui/kit';

/** The engine did not arrive. */
export function FailedTable() {
  return (
    <div className="ts-failed">
      <EmptyState
        icon={<WarningIcon />}
        title="The table is not ready"
        text="The engine that plays your opponents could not be loaded. Your chips are safe."
        action={
          <>
            <Button variant="primary" onClick={() => void session.resume()}>
              Try again
            </Button>
            <Button variant="plain" onClick={() => navigate('play')}>
              Back to the lobby
            </Button>
          </>
        }
      />
    </div>
  );
}
