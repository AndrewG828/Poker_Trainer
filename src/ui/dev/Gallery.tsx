import { useState } from 'react';
import type { ReactNode } from 'react';
import { classFromName, parseCard, parseCards } from '@/poker/cards';
import { changeSettings, settings } from '@/store/settings';
import { useStore } from '@/store/createStore';
import { CardRow, CardTile, PlayingCard, SuitIcon } from '@/ui/cards';
import {
  ACTION_COLORS,
  BarList,
  DecisionSummary,
  GRADE_ORDER,
  LineChart,
  PriceBar,
  RangeGrid,
  RangeLegend,
  Sparkline,
  StrategyBar,
  WinChart,
} from '@/ui/charts';
import * as Kit from '@/ui/kit';
import {
  Amount,
  Avatar,
  BackIcon,
  Badge,
  BoltIcon,
  Button,
  CheckIcon,
  ChipIcon,
  CloseIcon,
  ControlRow,
  DiceIcon,
  EmptyState,
  GearIcon,
  Glass,
  GradeBadge,
  GradeGlyph,
  HintIcon,
  HistoryIcon,
  IconButton,
  LevelIcon,
  Menu,
  MinusIcon,
  MoreIcon,
  PeopleIcon,
  Pill,
  PlusIcon,
  Popover,
  ProgressRing,
  RetryIcon,
  Row,
  Screen,
  Section,
  Segmented,
  SettingsButton,
  ShareIcon,
  Sheet,
  Slider,
  SoundOnIcon,
  Spinner,
  StatTile,
  Stepper,
  TargetIcon,
  Term,
  toast,
  Toggle,
  ToggleRow,
  TrashIcon,
} from '@/ui/kit';
import type { Detent, IconComponent } from '@/ui/kit';
import { defence, expected, lossPer100, luckPoints, turnRange, won } from './samples';
import './gallery.css';

/** Every component in every state, over the two backgrounds that are hardest on glass. Open it at #kit. */
export default function Gallery() {
  return (
    <Screen title="Kit" trailing={<SettingsButton />} className="g">
      <Appearance />
      <GlassOn background="felt" />
      <GlassOn background="photo" />
      <Dock />
      <Buttons />
      <Selection />
      <Overlays />
      <Lists />
      <Numbers />
      <People />
      <Cards />
      <Charts />
      <TypeAndColour />
      <Icons />
    </Screen>
  );
}

function Appearance() {
  const { glass, solid, felt, deck, motion } = useStore(settings);
  return (
    <Section title="Appearance" footer="These are the real settings. They change the whole app at once.">
      <ControlRow label="Glass" value={glass < 0.34 ? 'Clear' : glass > 0.66 ? 'Tinted' : 'Regular'}>
        <Slider label="Glass" value={glass} ticks={[0.5]} onChange={(next) => changeSettings({ glass: next })} />
      </ControlRow>
      <ControlRow label="Felt">
        <Segmented label="Felt" size="sm" value={felt} onChange={(next) => changeSettings({ felt: next })} options={(['emerald', 'midnight', 'graphite', 'bordeaux'] as const).map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} />
      </ControlRow>
      <ControlRow label="Motion">
        <Segmented label="Motion" size="sm" value={motion} onChange={(next) => changeSettings({ motion: next })} options={[{ value: 'system', label: 'System' }, { value: 'reduced', label: 'Reduced' }, { value: 'full', label: 'Full' }]} />
      </ControlRow>
      <ToggleRow title="Solid panels" subtitle="No transparency anywhere" checked={solid} onChange={(next) => changeSettings({ solid: next })} />
      <ToggleRow title="Four-colour deck" checked={deck === 'four'} onChange={(next) => changeSettings({ deck: next ? 'four' : 'two' })} />
    </Section>
  );
}

function Stage({ background, children }: { background: 'felt' | 'photo'; children: ReactNode }) {
  return (
    <div className={`g-stage k-bleed ${background === 'felt' ? 'g-felt' : 'g-photo'}`}>
      {children}
    </div>
  );
}

function GlassOn({ background }: { background: 'felt' | 'photo' }) {
  return (
    <Stage background={background}>
      <div className="g-line g-between">
        <IconButton label="Back">
          <BackIcon />
        </IconButton>
        <Pill surface="glass" onClick={() => toast('Blinds go up after 20 hands')}>
          50/100 · Hand 214
        </Pill>
        <IconButton label="Settings">
          <GearIcon />
        </IconButton>
      </div>
      <div className="g-line g-spread">
        <CardRow cards={parseCards('Ah Kd Qs')} width={50} />
        <IconButton label="Hint">
          <HintIcon />
        </IconButton>
        <IconButton label="Add" disabled>
          <PlusIcon />
        </IconButton>
      </div>
      <Glass size="panel" radius={34} k={0.5} pad={14} style={{ padding: 18 }}>
        <p className="t-headline">Panel at the default amount</p>
        <p className="t-sub t-2">Secondary text has to stay readable over every part of the picture behind it.</p>
        <p className="t-foot t-3">Tertiary text, only for what nobody needs.</p>
        <div className="g-line" style={{ marginTop: 12 }}>
          <Button size="sm">On glass</Button>
          <Button size="sm" variant="primary">
            Primary
          </Button>
          <IconButton surface="fill" size="sm" label="Close">
            <CloseIcon />
          </IconButton>
        </div>
      </Glass>
      <div className="g-line g-spread">
        <Glass size="bar" capsule k={0.75} style={{ padding: '12px 22px' }}>
          <span className="t-headline">Tab bar amount</span>
        </Glass>
        <Glass as="button" capsule prominent interactive className="g-fab">
          <ChipIcon size={22} />
          Sit down
        </Glass>
      </div>
    </Stage>
  );
}

function Dock() {
  const [size, setSize] = useState(1);
  const [amount, setAmount] = useState(0.5);
  const [fine, setFine] = useState(false);
  const presets = [
    ['33%', '6.5'],
    ['50%', '9.8'],
    ['75%', '14.6'],
    ['Pot', '19.5'],
    ['All-in', '89'],
  ];
  return (
    <Stage background="felt">
      <div className="g-seatline">
        <CardRow cards={parseCards('As Ks')} width={64} gap={4} />
      </div>
      <Glass size="bar" radius={34} pad={8} k={0.5} className="g-dock">
        <div className="g-dock-a">
          {fine ? (
            <>
              <IconButton surface="fill" size="sm" label="Less" onClick={() => setAmount((v) => Math.max(0, v - 0.02))}>
                <MinusIcon />
              </IconButton>
              <Slider label="Bet size" value={amount} onChange={setAmount} ticks={[0.18, 0.34, 0.5, 0.76]} fill="var(--bet-m)" valueText={`${(amount * 89).toFixed(1)} big blinds`} />
              <IconButton surface="fill" size="sm" label="More" onClick={() => setAmount((v) => Math.min(1, v + 0.02))}>
                <PlusIcon />
              </IconButton>
            </>
          ) : (
            presets.map(([name, total], i) => (
              <Button key={name} shape="concentric" className="g-preset" variant={i === size ? 'primary' : 'tonal'} detail={total} aria-pressed={i === size} onClick={() => setSize(i)}>
                {name}
              </Button>
            ))
          )}
        </div>
        <div className="g-dock-b">
          <Button shape="concentric" size="lg" variant="fold" shortcut="F" onClick={() => toast('Folded')} style={{ flex: 1 }}>
            Fold
          </Button>
          <Button shape="concentric" size="lg" variant="call" shortcut="C" amount="11" detail={['11 bb', 'need 31%']} style={{ flex: 1.25 }}>
            Call
          </Button>
          <Button
            shape="concentric"
            size="lg"
            variant={size === 4 ? 'allin' : 'raise'}
            shortcut="R"
            amount={fine ? (amount * 89).toFixed(1) : presets[size][1]}
            detail={fine ? `${Math.round(amount * 234)}% pot` : size === 4 ? 'whole stack' : `${presets[size][0]} pot`}
            onClick={() => setFine(!fine)}
            style={{ flex: 1.45 }}
          >
            {size === 4 && !fine ? 'All-in' : 'Raise to'}
          </Button>
        </div>
      </Glass>
    </Stage>
  );
}

function Buttons() {
  return (
    <Section title="Buttons" card={false}>
      <div className="g-stack">
        <Button variant="primary" size="lg" block>
          Play now
        </Button>
        <Button size="lg" block icon={<RetryIcon />}>
          Try this spot again
        </Button>
        <div className="g-line">
          <Button variant="primary">Primary</Button>
          <Button>Tonal</Button>
          <Button variant="plain">Plain</Button>
          <Button variant="danger" icon={<TrashIcon size={20} />}>
            Delete
          </Button>
        </div>
        <div className="g-line">
          <Button size="sm" variant="primary">
            Small
          </Button>
          <Button size="sm">Small</Button>
          <Button size="sm" variant="danger">
            Reset
          </Button>
          <Button size="sm" icon={<ShareIcon size={16} />}>
            Share
          </Button>
        </div>
        <div className="g-line">
          <Button variant="primary" loading>
            Dealing
          </Button>
          <Button loading>Saving</Button>
          <Button variant="primary" disabled>
            Disabled
          </Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="g-line">
          <IconButton label="Share">
            <ShareIcon />
          </IconButton>
          <IconButton surface="fill" label="Retry">
            <RetryIcon />
          </IconButton>
          <IconButton surface="plain" label="More">
            <MoreIcon />
          </IconButton>
          <IconButton surface="fill" size="sm" label="Close">
            <CloseIcon />
          </IconButton>
          <IconButton surface="fill" label="Not now" disabled>
            <PlusIcon />
          </IconButton>
          <Spinner label="Loading" />
          <Spinner size={16} />
        </div>
      </div>
    </Section>
  );
}

function Selection() {
  const [tab, setTab] = useState('decision');
  const [street, setStreet] = useState(1);
  const [depth, setDepth] = useState(100);
  const [sound, setSound] = useState(true);
  const [volume, setVolume] = useState(0.6);
  const [players, setPlayers] = useState(6);
  const [filter, setFilter] = useState('all');
  return (
    <Section title="Choosing" card={false}>
      <div className="g-stack">
        <Segmented label="View" value={tab} onChange={setTab} options={[{ value: 'decision', label: 'Decision' }, { value: 'range', label: 'Range' }, { value: 'luck', label: 'Luck' }]} />
        <Segmented label="Street" size="sm" value={street} onChange={setStreet} options={['Preflop', 'Flop', 'Turn', 'River'].map((label, value) => ({ value, label }))} />
        <Segmented label="Buy-in" value={depth} onChange={setDepth} options={[50, 100, 200].map((value) => ({ value, label: `${value} bb`, disabled: value === 200 }))} />
        <div className="g-line">
          {['all', 'mistakes', 'big pots', 'bluffs'].map((name) => (
            <Pill key={name} selected={filter === name} onClick={() => setFilter(name)} icon={name === 'mistakes' ? <TargetIcon /> : undefined}>
              {name[0].toUpperCase() + name.slice(1)}
            </Pill>
          ))}
          <Pill>6-max</Pill>
        </div>
        <div className="k-card k-surface">
          <ToggleRow leading={<SoundOnIcon />} title="Sound" checked={sound} onChange={setSound} />
          <ToggleRow title="Unavailable" checked disabled onChange={() => {}} />
          <ControlRow label="Volume" value={`${Math.round(volume * 100)}%`} hint="A hint under a control explains it in one line.">
            <Slider label="Volume" value={volume} onChange={setVolume} disabled={!sound} />
          </ControlRow>
          <Row leading={<PeopleIcon />} title="Players" trailing={<Stepper label="Players" value={players} onChange={setPlayers} min={2} max={8} />} />
        </div>
        <div className="g-line">
          <Toggle label="On" checked={sound} onChange={setSound} />
          <Toggle label="Off" checked={!sound} onChange={(on) => setSound(!on)} />
          <Stepper label="Buy-in" value={100} onChange={() => {}} min={20} max={100} format={(v) => `${v} bb`} />
        </div>
      </div>
    </Section>
  );
}

function Overlays() {
  const [sheet, setSheet] = useState<'large' | 'medium' | 'fit' | 'open table' | 'side' | null>(null);
  const [nested, setNested] = useState(false);
  const [speed, setSpeed] = useState('Normal');
  const detents: Record<NonNullable<typeof sheet>, readonly Detent[]> = { large: ['large'], medium: ['medium', 'large'], fit: ['fit'], 'open table': ['medium', 'large'], side: ['large'] };
  const close = () => setSheet(null);
  return (
    <Section title="Over the page" card={false}>
      <div className="g-stack">
        <div className="g-line">
          {(Object.keys(detents) as (keyof typeof detents)[]).map((name) => (
            <Button key={name} size="sm" onClick={() => setSheet(name)}>
              {name[0].toUpperCase() + name.slice(1)} sheet
            </Button>
          ))}
        </div>
        <div className="g-line">
          <Menu
            label="Hand"
            trigger={
              <IconButton label="More">
                <MoreIcon />
              </IconButton>
            }
            items={[
              { label: 'Play again from here', icon: <RetryIcon />, onSelect: () => toast('Ready', { icon: <CheckIcon /> }) },
              { label: 'Share hand', detail: 'As a picture or as text', icon: <ShareIcon />, onSelect: () => {} },
              'divider',
              { label: 'Delete', icon: <TrashIcon />, danger: true, onSelect: () => toast('Hand deleted', { action: { label: 'Undo', onPress: () => {} } }) },
            ]}
          />
          <Menu
            label="Speed"
            trigger={<Pill surface="glass">Speed: {speed}</Pill>}
            items={['Relaxed', 'Normal', 'Fast', 'Turbo'].map((label) => ({ label, checked: label === speed, onSelect: () => setSpeed(label) }))}
          />
          <Popover label="Seat" trigger={<Button size="sm">Player</Button>}>
            <div className="g-line">
              <Avatar name="Nora" colors={['#7FD1C0', '#2A6F7C']} />
              <div>
                <p className="t-headline">Nora</p>
                <p className="t-foot t-2">Tight and patient</p>
              </div>
            </div>
          </Popover>
          <Button size="sm" onClick={() => toast('Copied')}>
            Toast
          </Button>
          <Button size="sm" onClick={() => toast('Hand saved to your history', { icon: <CheckIcon />, action: { label: 'View', onPress: () => {} } })}>
            Toast with action
          </Button>
        </div>
        <p className="t-body">
          You had the right{' '}
          <Term title="Pot odds" text="The price of a call: what you pay compared with what you can win. Paying 1 to win 3 needs 25% equity.">
            pot odds
          </Term>{' '}
          for this call, but{' '}
          <Term title="Reverse implied odds" text="What you lose later when you hit your hand and somebody else has a better one.">
            reverse implied odds
          </Term>{' '}
          made it worse.
        </p>
      </div>
      <Sheet
        open={sheet !== null}
        onClose={close}
        title={sheet === 'fit' ? 'Leave the table?' : 'Turn: call was right'}
        detents={sheet ? detents[sheet] : undefined}
        modal={sheet !== 'open table'}
        wide={sheet === 'side' || sheet === 'open table' ? 'side' : 'center'}
        trailing={
          sheet === 'large' ? (
            <IconButton surface="fill" size="sm" label="Share">
              <ShareIcon />
            </IconButton>
          ) : undefined
        }
        footer={
          <>
            <Button size="lg" onClick={() => setNested(true)}>
              Retry
            </Button>
            <Button size="lg" variant="primary" onClick={close}>
              Next hand
            </Button>
          </>
        }
      >
        {sheet === 'fit' ? (
          <p className="t-body t-2">Your stack of 112 bb goes back to your bankroll.</p>
        ) : (
          <>
            <div className="g-stack">
              <GradeBadge grade="best" size="lg" />
              <p className="t-body">
                You needed 25%{' '}
                <Term title="Equity" text="Your share of the pot: how often you would win if all cards were dealt now.">
                  equity
                </Term>{' '}
                and had 34%. Calling keeps all of his bluffs in.
              </p>
              <PriceBar price={{ kind: 'call', needed: 0.25, had: 0.34, playsLike: 0.28 }} />
            </div>
            <Section title="Balanced play">
              <div className="k-pad">
                <StrategyBar chosen={1} mix={[{ label: 'Raise 30', share: 0.18, color: ACTION_COLORS.betM }, { label: 'Call', share: 0.7, color: ACTION_COLORS.check }, { label: 'Fold', share: 0.12, color: ACTION_COLORS.fold }]} />
              </div>
            </Section>
            <Section title="Settings in a sheet" footer="Rows on glass use the same fills as rows on the page.">
              <Row title="Level" value="Standard" chevron />
              <Row title="Opponents" value="Adaptive" chevron />
              <ToggleRow title="Haptics" checked onChange={() => {}} />
            </Section>
          </>
        )}
      </Sheet>
      <Sheet open={nested} onClose={() => setNested(false)} title="A sheet on a sheet" detents={['fit']}>
        <p className="t-body t-2">The one below is inert until this one is gone. Escape closes this one first.</p>
      </Sheet>
    </Section>
  );
}

function Lists() {
  const [level, setLevel] = useState('Standard');
  const [stakes, setStakes] = useState('$1/$2');
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Section title="Last hands" trailing={<a href="#hands">Show all</a>} footer="Rows are links, buttons or plain text.">
        <Row leading={<GradeGlyph grade="blunder" size={24} label="Blunder" />} title={<HandTitle hole="Ah Kd" board="Ts 7h 2c Jd 7s" />} subtitle="Lost at showdown · −7.2 bb of value" value="−89" href="#hands/1" />
        <Row leading={<GradeGlyph grade="best" size={24} label="Best" />} title={<HandTitle hole="9s 9c" board="Ks 9d 4h" />} subtitle="Won on the flop" value="+12.5" href="#hands/2" />
        <Row leading={<GradeGlyph grade="inaccuracy" size={24} label="Inaccuracy" />} title={<HandTitle hole="Jh Th" board="" />} subtitle="Folded before the flop" value="−1" href="#hands/3" />
      </Section>
      <Section title="Coach">
        {['Beginner', 'Standard', 'Expert'].map((name) => (
          <Row key={name} leading={<LevelIcon />} title={name} subtitle={name === 'Beginner' ? 'Plain words, small errors are forgiven' : undefined} selected={name === level} onClick={() => setLevel(name)} />
        ))}
        <Row title="Reset statistics" danger onClick={() => {}} />
      </Section>
      <Section title="Rows that open">
        <Menu
          label="Stakes"
          align="end"
          trigger={<Row title="Stakes" value={stakes} subtitle="You have 25 buy-ins. That is plenty." chevron="menu" />}
          items={['$0.50/$1', '$1/$2', '$2/$5'].map((label) => ({ label, checked: label === stakes, onSelect: () => setStakes(label) }))}
        />
        <Row leading={<ShareIcon />} title="Back up" subtitle="Hands, bankroll and settings in one file" chevron="fold" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)} />
        {isOpen && <p className="k-pad t-sub t-2">What a row opens belongs to the screen.</p>}
      </Section>
      <Section>
        <EmptyState icon={<HistoryIcon />} title="No hands yet" text="Every hand you play is kept here, with the coach's view of each decision." action={<Button variant="primary">Play a hand</Button>} />
      </Section>
    </>
  );
}

function HandTitle({ hole, board }: { hole: string; board: string }) {
  return (
    <span className="g-hand">
      <CardRow cards={parseCards(hole)} width={22} gap={2} />
      <CardRow cards={parseCards(board)} width={18} gap={2} />
    </span>
  );
}

function Numbers() {
  const [stack, setStack] = useState(10000);
  const bb = { units: 'bb', bb: 100 } as const;
  return (
    <Section title="Numbers" card={false}>
      <div className="g-tiles">
        <StatTile label="Given away" value="7.4" delta={{ value: -1.2, text: '1.2', better: 'down' }} detail="bb per 100 hands" graphic={<Sparkline values={lossPer100} width={72} />} />
        <StatTile label="Good decisions" value="82%" delta={{ value: 3, text: '3 pts', better: 'up' }} graphic={<ProgressRing value={0.82} size={38} stroke={5} color="var(--best)" />} />
        <StatTile label="Result" value="+4.1" unit="bb/100" detail="since 3 March" />
        <StatTile label="Bankroll" value={<Amount value={125000} />} delta={{ value: -4, text: '$42', better: 'up' }} />
      </div>
      <div className="g-line" style={{ marginTop: 16 }}>
        <span className="t-title-1">
          <Amount value={stack} units={bb} fixed unit />
        </span>
        <span className="t-title-3">
          <Amount value={stack} />
        </span>
        <span className="t-title-3">
          <Amount value={stack - 10000} units={bb} sign />
        </span>
        <Button size="sm" onClick={() => setStack((v) => v + 4750)}>
          Win
        </Button>
        <Button size="sm" onClick={() => setStack((v) => v - 3125)}>
          Lose
        </Button>
      </div>
      <div className="g-line" style={{ marginTop: 16 }}>
        {GRADE_ORDER.map((grade) => (
          <GradeBadge key={grade} grade={grade} />
        ))}
      </div>
      <div className="g-line" style={{ marginTop: 12 }}>
        <GradeBadge grade="mistake" size="sm" />
        <GradeBadge grade="blunder" size="lg" />
        {GRADE_ORDER.map((grade) => (
          <GradeGlyph key={grade} grade={grade} size={24} label={grade} />
        ))}
      </div>
      <div className="g-line" style={{ marginTop: 12 }}>
        <Badge>BTN</Badge>
        <Badge tone="strong">New</Badge>
        <Badge tone="gold" icon={<BoltIcon size={14} />}>
          Your turn
        </Badge>
        <Badge tone="good">Fine</Badge>
        <Badge tone="warn">A bit high</Badge>
        <Badge tone="bad">Too high</Badge>
        <Badge icon={<DiceIcon size={14} />}>Coin flip</Badge>
      </div>
    </Section>
  );
}

const PLAYERS: readonly (readonly [string, readonly [string, string]])[] = [
  ['Nora', ['#7FD1C0', '#2A6F7C']],
  ['Felix', ['#F2B27A', '#A8552E']],
  ['Ines', ['#B9A4F0', '#5B45A8']],
  ['Viktor', ['#8FA3BF', '#3C4A63']],
  ['Mika', ['#F0A0B4', '#A03A5C']],
  ['Otto', ['#D9CF8A', '#7A6B2C']],
];

function People() {
  const [turn, setTurn] = useState(1);
  return (
    <Stage background="felt">
      <div className="g-line g-spread">
        {PLAYERS.map(([name, colors], i) => (
          <button key={name} type="button" aria-label={`Turn: ${name}`} style={{ borderRadius: '50%' }} onClick={() => setTurn(i)}>
            <Avatar name={name} colors={colors} turn={i === turn} />
          </button>
        ))}
      </div>
      <div className="g-line g-spread">
        <Avatar name="Nora" colors={PLAYERS[0][1]} size={60} turn progress={0.68} />
        <Avatar name="You" monogram="You" colors={['#F4F6F8', '#A9B1BD']} size={60} />
        <Avatar name="Ines" colors={PLAYERS[2][1]} size={32} />
        <Avatar name="Otto" colors={PLAYERS[5][1]} size={28} turn />
        <ProgressRing value={0.34} size={60} stroke={6} color="var(--gold)" label="Win chance">
          <span className="t-foot">34%</span>
        </ProgressRing>
        <ProgressRing value={0} />
        <ProgressRing value={1} />
      </div>
    </Stage>
  );
}

function Cards() {
  const [down, setDown] = useState(false);
  const [won, setWon] = useState(false);
  const board = parseCards('Ts 7h 2c Jd 7s');
  const winning = parseCards('Ts 7h Jd 7s Tc');
  return (
    <>
      <Stage background="felt">
        <div className="g-line g-spread">
          {parseCards('As Kh Qd Jc').map((card) => (
            <PlayingCard key={card} card={card} width={72} />
          ))}
        </div>
        <div className="g-line g-spread" style={{ gap: 6 }}>
          {board.map((card, i) => (
            <PlayingCard key={card} card={card} width={50} faceDown={down} flipMs={280} flipDelay={i * 90} winning={won && winning.includes(card)} dimmed={won && !winning.includes(card)} />
          ))}
        </div>
        <div className="g-line g-spread" style={{ gap: 4 }}>
          {parseCards('Tc 9h').map((card) => (
            <PlayingCard key={card} card={card} width={64} winning={won && winning.includes(card)} dimmed={won && !winning.includes(card)} />
          ))}
        </div>
        <div className="g-line g-spread">
          <Button size="sm" onClick={() => setDown(!down)}>
            Turn over
          </Button>
          <Button size="sm" onClick={() => setWon(!won)}>
            Showdown
          </Button>
        </div>
        <div className="g-line g-spread">
          {[100, 64, 40, 28].map((width) => (
            <PlayingCard key={width} card={null} width={width} />
          ))}
        </div>
      </Stage>
      <Section title="Card sizes" card={false}>
        <div className="g-line g-bottom">
          {[27, 30, 36, 40, 50, 64, 84, 100].map((width, i) => (
            <PlayingCard key={width} card={parseCard(['Ad', 'Kh', 'Tc', 'Ts', 'Qd', '8h', 'Ac', 'Js'][i])} width={width} />
          ))}
        </div>
        <div className="g-line" style={{ marginTop: 16 }}>
          <CardRow cards={parseCards('Ah Kd Qs Jc Th')} width={26} gap={3} />
          <CardRow cards={parseCards('9h 9d')} width={22} gap={2} />
          <CardRow cards={parseCards('Ts 7c')} width={18} gap={2} />
          <CardTile card={parseCard('As')} width={26} winning />
          <CardTile card={parseCard('2d')} width={26} dimmed />
        </div>
        <div className="g-line" style={{ marginTop: 16 }}>
          <CardRow cards={[...parseCards('Ts 7h 2c'), null, null]} width={40} label="Board" />
          <CardRow cards={[...parseCards('Ts 7h 2c'), null, null]} width={22} label="Board" />
        </div>
        <div className="g-line t-body" style={{ marginTop: 16 }}>
          <span className="g-hand">
            A<SuitIcon suit="s" /> K<SuitIcon suit="h" /> Q<SuitIcon suit="d" /> J<SuitIcon suit="c" />
          </span>
          <span className="g-hand t-2">
            two-colour <CardRow cards={parseCards('As Kh Qd Jc')} width={26} deck="two" />
          </span>
        </div>
      </Section>
    </>
  );
}

const count = (n: number) => `Hand ${Math.round(n)}`;
const signedBb = (v: number) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(1)}`;
const wholeBb = (v: number) => `${v < 0 ? '\u2212' : ''}${Math.abs(v)}`;

function Charts() {
  const [cell, setCell] = useState<number | null>(null);
  const byGrade = { best: 148, good: 61, inaccuracy: 27, mistake: 13, blunder: 5 };
  return (
    <>
      <Section title="Preflop chart" padded>
        <div className="g-stack">
          <RangeGrid label="Big blind against a button raise" {...defence} selected={cell} onSelect={setCell} hero={classFromName('JTs')} />
          <RangeLegend actions={defence.actions} shares={[0.01, 0.09, 0.27, 0.63]} />
        </div>
      </Section>
      <Section title="Range on the turn" padded>
        <div className="g-stack">
          <RangeGrid label="Your range on the turn" {...turnRange} hero={classFromName('A5s')} />
          <RangeLegend actions={turnRange.actions} />
        </div>
      </Section>
      <Section title="Price" padded>
        <div className="g-stack g-loose">
          <PriceBar price={{ kind: 'call', needed: 0.25, had: 0.34, playsLike: 0.33 }} />
          <PriceBar price={{ kind: 'call', needed: 0.33, had: 0.36, playsLike: 0.24 }} />
          <PriceBar price={{ kind: 'call', needed: 0.31, had: 0.12, playsLike: 0.1 }} />
          <PriceBar price={{ kind: 'call', needed: 0.41, had: 0.38, playsLike: null, span: [0.3, 0.45] }} />
          <PriceBar price={{ kind: 'call', needed: 0.27, had: 0.52, playsLike: null, span: [0.4, 0.65] }} />
          <PriceBar price={{ kind: 'bet', foldsNeeded: 0.4, folds: 0.52, equityWhenCalled: 0.21 }} />
          <PriceBar price={{ kind: 'bet', foldsNeeded: 0, folds: 0.38, equityWhenCalled: 0.64 }} />
        </div>
      </Section>
      <Section title="Mix" padded>
        <div className="g-stack g-loose">
          <StrategyBar chosen={2} mix={[{ label: 'All-in 89', share: 0.08, color: ACTION_COLORS.allin }, { label: 'Raise 30', share: 0.18, color: ACTION_COLORS.betM }, { label: 'Call', share: 0.62, color: ACTION_COLORS.check }, { label: 'Fold', share: 0.12, color: ACTION_COLORS.fold }]} />
          <StrategyBar chosen={3} mix={[{ label: 'Bet 150%', share: 0.31, color: ACTION_COLORS.betL }, { label: 'Bet 33%', share: 0.25, color: ACTION_COLORS.betS }, { label: 'Check', share: 0.44, color: ACTION_COLORS.check }, { label: 'Fold', share: 0, color: ACTION_COLORS.fold }]} />
          <StrategyBar size="sm" mix={[{ label: 'Raise', share: 0.4, color: ACTION_COLORS.betM }, { label: 'Call', share: 0.35, color: ACTION_COLORS.check }, { label: 'Fold', share: 0.25, color: ACTION_COLORS.fold }]} />
        </div>
      </Section>
      <Section title="Results" padded>
        <LineChart
          label="Big blinds won over 640 hands"
          formatX={count}
          formatY={signedBb}
          formatTick={wholeBb}
          series={[
            { label: 'Won', color: 'var(--data-1)', values: won, area: true },
            { label: 'Without luck', color: 'var(--data-2)', values: expected, dotted: true },
          ]}
        />
      </Section>
      <Section title="Given away per 100 hands" padded>
        <LineChart label="Big blinds given away per 100 hands" height={130} formatX={(n) => `Week ${n}`} formatY={(v) => `${v.toFixed(1)} bb`} formatTick={(v) => String(v)} series={[{ label: 'Lower is better', color: 'var(--data-1)', values: lossPer100, area: true }]} />
      </Section>
      <Section title="Chance to win" padded>
        <WinChart points={luckPoints} />
      </Section>
      <Section title="Decisions" padded>
        <DecisionSummary byGrade={byGrade} />
      </Section>
      <Section title="Habits" padded>
        <BarList
          items={[
            { key: 'a', label: 'Fold to a flop bet', you: 0.61, target: 0.43, verdict: <Badge tone="bad">too often</Badge>, note: 'Defend more pairs and draws against small bets.' },
            { key: 'b', label: 'Bet the flop after raising', you: 0.58, target: 0.55, verdict: <Badge tone="good">fine</Badge> },
            { key: 'c', label: 'Raise the river', you: 0.02, target: 0.09, verdict: <Badge tone="warn">rarely</Badge> },
            { key: 'd', label: 'Call a 4-bet', you: null, target: 0.31 },
          ]}
        />
      </Section>
    </>
  );
}

const TYPE = ['t-large-title', 't-title-1', 't-title-2', 't-title-3', 't-headline', 't-body', 't-sub', 't-foot', 't-cap', 't-micro'];
const COLOURS = ['--text', '--text-2', '--text-3', '--gold', '--on', '--fold', '--check', '--bet-s', '--bet-m', '--bet-l', '--allin', '--best', '--good', '--inaccuracy', '--mistake', '--blunder', '--data-1', '--data-2'];

function TypeAndColour() {
  return (
    <Section title="Type and colour" padded>
      <div className="g-stack">
        {TYPE.map((name) => (
          <p key={name} className={name}>
            Raise to 47.5 <span className="t-foot t-2">{name}</span>
          </p>
        ))}
        <div className="g-line">
          {COLOURS.map((name) => (
            <span key={name} className="g-swatch" title={name} style={{ background: `var(${name})` }} />
          ))}
        </div>
      </div>
    </Section>
  );
}

const ICONS = Object.entries(Kit).filter((entry): entry is [string, IconComponent] => entry[0].endsWith('Icon'));

function Icons() {
  return (
    <Section title={`Icons (${ICONS.length})`} padded>
      <div className="g-icons">
        {ICONS.map(([name, Icon]) => (
          <figure key={name}>
            <Icon />
            <figcaption>{name.replace('Icon', '')}</figcaption>
          </figure>
        ))}
      </div>
    </Section>
  );
}
