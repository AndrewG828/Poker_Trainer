import type { ComponentPropsWithRef, CSSProperties, ElementType, ReactNode, Ref } from 'react';
import { cx } from './cx';
import type { GlassOptions } from './glassEffects';
import { useGlass, useMergedRef } from './hooks';

type GlassTag = 'div' | 'section' | 'nav' | 'header' | 'footer' | 'aside' | 'span' | 'button' | 'a';

export type GlassProps<T extends GlassTag = 'div'> = GlassOptions & {
  /** Element to render. Default div. */
  readonly as?: T;
  /** By the short side: control up to 63px, bar 64 to 140px, panel from 150px. Thicker glass blurs more. */
  readonly size?: 'control' | 'bar' | 'panel';
  readonly capsule?: boolean;
  /** Glass amount of this surface at the default setting: 0 clear, .5 regular, 1 tinted. */
  readonly k?: number;
  /** Corner radius in px. Children on the glass become concentric when `pad` is given too. */
  readonly radius?: number;
  /** Padding between the edge and the fills on the glass, in px. */
  readonly pad?: number;
  /** The one floating primary action of a screen: white glass, dark text. */
  readonly prominent?: boolean;
  readonly children?: ReactNode;
} & Omit<ComponentPropsWithRef<T>, 'as' | 'size' | 'children'>;

/** A Liquid Glass surface. Only for controls that float above content; things on it use plain fills. */
export function Glass<T extends GlassTag = 'div'>({
  as,
  size = 'control',
  capsule = false,
  k,
  radius,
  pad,
  prominent = false,
  interactive = false,
  lens = true,
  className,
  style,
  ref,
  children,
  ...rest
}: GlassProps<T>) {
  const Tag = (as ?? 'div') as ElementType;
  const glass = useGlass<HTMLElement>({ interactive, lens });
  const merged = useMergedRef(glass, ref as Ref<HTMLElement> | undefined);
  return (
    <Tag
      ref={merged}
      className={cx('lg', size !== 'control' && `lg--${size}`, capsule && 'lg--capsule', prominent && 'lg--prominent', className)}
      style={{ ...glassVars({ k, radius, pad }), ...(style as CSSProperties | undefined) }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function glassVars({ k, radius, pad }: { k?: number; radius?: number; pad?: number }): CSSProperties {
  const vars: Record<string, string> = {};
  if (k !== undefined) vars['--lg-k'] = String(k);
  if (radius !== undefined) vars['--lg-r'] = `${radius}px`;
  if (pad !== undefined) vars['--lg-pad'] = `${pad}px`;
  return vars;
}
