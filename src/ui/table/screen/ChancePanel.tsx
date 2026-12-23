import type { CSSProperties } from 'react';
import type { WatchDock } from './dockModel';
import { chancesOf } from './words';

/** All chips are in and the cards decide: how often the player wins from here. */
export function ChancePanel({ chance }: { readonly chance: NonNullable<WatchDock['chance']> }) {
  const win = chance.equity - chance.tie / 2;
  return (
    <div className="dock-chance">
      <dl>
        {chancesOf(chance).map(([name, share]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className="num">{share}</dd>
          </div>
        ))}
      </dl>
      <div className="dock-chance-bar" style={{ '--win': win, '--split': chance.tie } as CSSProperties} aria-hidden="true">
        <span />
        <span />
      </div>
    </div>
  );
}
