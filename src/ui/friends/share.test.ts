// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShare, copy, leadsNowhere, messageFor, share } from './share';

const LINK = 'http://192.168.1.5:4173/#friends/KXY42';
/** What the browser has. Over http in the home network it is next to nothing. */
const has = (changes: object) => vi.stubGlobal('navigator', changes);
const oldCopy = (works: () => boolean) => {
  const copied: string[] = [];
  document.execCommand = () => {
    copied.push((document.activeElement as HTMLInputElement).value);
    return works();
  };
  return copied;
};

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'execCommand');
});

describe('an invitation', () => {
  it('is a link where there is one, and the code otherwise', () => {
    expect(messageFor('KXY42', LINK)).toBe(`Play poker with me: ${LINK}`);
    expect(messageFor('KXY42', null)).toContain('KXY42');
  });

  it('is useless to others when it names this computer only', () => {
    expect([LINK, 'http://localhost:4173/#friends/KXY42', null].map(leadsNowhere)).toEqual([false, true, false]);
  });

  it('is not sent twice because somebody has closed the menu', async () => {
    has({ share: () => Promise.reject(new DOMException('', 'AbortError')) });
    expect(canShare()).toBe(true);
    expect(await share('KXY42', LINK)).toBe(true);
    has({ share: () => Promise.reject(new DOMException('', 'NotAllowedError')) });
    expect(await share('KXY42', LINK)).toBe(false);
  });
});

describe('copying', () => {
  it('works without a clipboard, and leaves the page and the focus as they were', async () => {
    has({});
    expect(canShare()).toBe(false);
    document.body.innerHTML = '<button></button>';
    document.querySelector('button')!.focus();
    const copied = oldCopy(() => true);
    expect(await copy(LINK)).toBe(true);
    expect(copied).toEqual([LINK]);
    expect(document.body.innerHTML).toBe('<button></button>');
    expect(document.activeElement).toBe(document.querySelector('button'));
  });

  it('takes the old way too when the clipboard is not allowed', async () => {
    has({ clipboard: { writeText: () => Promise.reject(new DOMException('', 'NotAllowedError')) } });
    const copied = oldCopy(() => true);
    expect(await copy(LINK)).toBe(true);
    expect(copied).toEqual([LINK]);
  });

  it('says when nothing works', async () => {
    has({});
    oldCopy(() => false);
    expect(await copy(LINK)).toBe(false);
    document.execCommand = () => {
      throw new Error('Not here');
    };
    expect(await copy(LINK)).toBe(false);
  });
});
