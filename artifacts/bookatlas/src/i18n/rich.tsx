import { createElement, Fragment, type ReactNode } from 'react';

/**
 * A translated sentence with links or bold words inside, kept whole so each language can order its words:
 * `rich(t('Read our <0>terms</0> and <1>privacy notice</1>.'), [(c) => <a href="/legal">{c}</a>, (c) => <a href="/privacy">{c}</a>])`.
 * Tags are numbered from 0; text outside them is shown as it is.
 */
export function rich(text: string, parts: Array<(children: ReactNode) => ReactNode>): ReactNode {
  const out: ReactNode[] = [];
  const re = /<(\d+)>(.*?)<\/\1>/gs;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const render = parts[Number(m[1])];
    out.push(createElement(Fragment, { key: out.length }, render ? render(m[2]) : m[2]));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return createElement(Fragment, null, ...out);
}
