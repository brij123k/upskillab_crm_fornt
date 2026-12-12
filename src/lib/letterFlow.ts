/**
 * Flows letter content across letterhead pages so each page is filled before
 * the next one starts (instead of fixed, half-empty pages).
 *
 * The content is measured off-screen with the same CSS as the letterhead body
 * (640 x 860 px, `.lh-editable .dense`). Top-level blocks are packed in order:
 *  - lists (ol/ul) are split between items, numbering continues on the next page;
 *  - long paragraphs / list items are split between sentences;
 *  - headings are never left alone at the bottom of a page;
 *  - `<div class="keep">` blocks (signature, acceptance) are never split.
 * `footerHtml` (the employee signature line) ends every page.
 */
import '@/components/letters/letterhead.css';

const BODY_W = 640;
const BODY_H = 860;
const SAFETY = 8; // px kept free at the bottom of each page

async function fontsReady() {
  const fonts = (document as any).fonts;
  if (!fonts) return;
  try {
    await Promise.race([
      Promise.all(['400 11px Poppins', '600 11px Poppins', '700 11px Poppins', 'italic 400 11px Poppins'].map((f) => fonts.load(f))).then(() => fonts.ready),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch {
    /* measure with whatever is loaded */
  }
}

const isHeading = (el: Element | null) => {
  if (!el) return false;
  if (/^H[1-6]$/.test(el.tagName)) return true;
  // "<p><b>Other Benefits</b></p>" style labels
  if (el.tagName === 'P') {
    const b = el.querySelector('b,strong');
    const text = (el.textContent || '').trim();
    return !!b && text.length > 0 && text.length < 60 && (b.textContent || '').trim() === text;
  }
  return false;
};

/** Splits an element's inline content into sentence-sized pieces (inline tags kept whole). */
function sentencePieces(el: Element): Node[][] {
  const pieces: Node[][] = [];
  let cur: Node[] = [];
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parts = (node.textContent || '').split(/(?<=[.;:?!])\s+(?=\S)/);
      parts.forEach((t, i) => {
        if (i > 0) {
          pieces.push(cur);
          cur = [];
        }
        if (t) cur.push(document.createTextNode(i < parts.length - 1 ? `${t} ` : t));
      });
    } else {
      cur.push(node.cloneNode(true));
    }
  }
  if (cur.length) pieces.push(cur);
  return pieces.filter((p) => p.length);
}

export async function flowLetterPages(contentHtml: string, footerHtml = '', bodyHeight = BODY_H): Promise<string[]> {
  if (typeof document === 'undefined') return [];
  await fontsReady();

  const host = document.createElement('div');
  host.className = 'lh-editable';
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${BODY_W}px;height:auto;overflow:visible;visibility:hidden;pointer-events:none;font-family:'Poppins',sans-serif;color:#111111;`;
  document.body.appendChild(host);

  const limit = bodyHeight - SAFETY;
  const src = document.createElement('div');
  src.innerHTML = contentHtml;
  const queue: Element[] = Array.from(src.children);
  const pages: string[] = [];

  let page!: HTMLDivElement;
  let footer: HTMLElement | null = null;
  const openPage = () => {
    host.innerHTML = '';
    page = document.createElement('div');
    page.className = 'dense';
    page.style.display = 'flow-root';
    host.appendChild(page);
    footer = null;
    if (footerHtml) {
      const f = document.createElement('div');
      f.innerHTML = footerHtml;
      footer = f.firstElementChild as HTMLElement;
      if (footer) page.appendChild(footer);
    }
  };
  const blocks = () => Array.from(page.children).filter((c) => c !== footer);
  const add = (el: Element) => page.insertBefore(el, footer);
  const fits = () => page.offsetHeight <= limit;
  const closePage = () => {
    const html = page.innerHTML.trim();
    if (blocks().length) pages.push(`<div class="dense">\n${html}\n</div>`);
    openPage();
  };

  /** Puts as many sentences of `el` as fit; returns the rest (or null if nothing fit). */
  const splitText = (el: Element): Element | null => {
    const pieces = sentencePieces(el);
    if (pieces.length < 2) return null;
    const head = el.cloneNode(false) as HTMLElement;
    add(head);
    let used = 0;
    for (const p of pieces) {
      p.forEach((n) => head.appendChild(n.cloneNode(true)));
      if (!fits()) {
        p.forEach(() => head.removeChild(head.lastChild!));
        break;
      }
      used++;
    }
    if (used === 0 || used === pieces.length) {
      head.remove();
      return null;
    }
    head.style.textAlignLast = 'justify';
    const rest = el.cloneNode(false) as HTMLElement;
    pieces.slice(used).forEach((p) => p.forEach((n) => rest.appendChild(n.cloneNode(true))));
    return rest;
  };

  /** Splits a list between items (and, if needed, inside the first item that does not fit). */
  const splitList = (el: Element): Element | null => {
    const items = Array.from(el.children);
    if (!items.length) return null;
    const isOl = el.tagName === 'OL';
    const start = isOl ? Number(el.getAttribute('start')) || 1 : 1;
    const head = el.cloneNode(false) as HTMLElement;
    add(head);
    let used = 0;
    for (const li of items) {
      head.appendChild(li.cloneNode(true));
      if (!fits()) {
        head.removeChild(head.lastChild!);
        break;
      }
      used++;
    }
    let partial: Element | null = null;
    if (used < items.length) {
      // try to put the first part of the next item here
      const li = items[used];
      const shell = li.cloneNode(false) as HTMLElement;
      head.appendChild(shell);
      const pieces = sentencePieces(li);
      let n = 0;
      if (pieces.length > 1) {
        for (const p of pieces) {
          p.forEach((x) => shell.appendChild(x.cloneNode(true)));
          if (!fits()) {
            p.forEach(() => shell.removeChild(shell.lastChild!));
            break;
          }
          n++;
        }
      }
      if (n > 0 && n < pieces.length) {
        shell.style.textAlignLast = 'justify';
        partial = li.cloneNode(false) as HTMLElement;
        (partial as HTMLElement).style.listStyleType = 'none';
        pieces.slice(n).forEach((p) => p.forEach((x) => partial!.appendChild(x.cloneNode(true))));
      } else {
        shell.remove();
      }
    }
    if (used === 0 && !partial) {
      head.remove();
      return null;
    }
    const remaining = items.slice(used + (partial ? 1 : 0));
    if (!partial && !remaining.length) return null; // everything fit (should not happen)
    const rest = el.cloneNode(false) as HTMLElement;
    if (partial) rest.appendChild(partial);
    remaining.forEach((li) => rest.appendChild(li.cloneNode(true)));
    // the hidden continuation item keeps the number of the item it continues
    if (isOl) rest.setAttribute('start', String(start + used));
    return rest;
  };

  try {
    openPage();
    let guard = 0;
    while (queue.length && guard++ < 2000) {
      const el = queue.shift()!;
      add(el);
      if (fits()) continue;
      el.remove();

      let rest: Element | null = null;
      const keep = el.classList.contains('keep') || el.tagName === 'TABLE' || isHeading(el);
      if (!keep) {
        if (el.tagName === 'OL' || el.tagName === 'UL') rest = splitList(el);
        else if (el.tagName === 'P' || el.tagName === 'LI') rest = splitText(el);
      }

      if (rest) {
        queue.unshift(rest);
      } else if (!blocks().length) {
        // bigger than a whole page: place it anyway so nothing is lost
        add(el);
      } else {
        queue.unshift(el);
        // don't leave a heading alone at the bottom of the page
        const last = blocks()[blocks().length - 1];
        if (isHeading(last) && blocks().length > 1) {
          last.remove();
          queue.unshift(last);
        }
      }
      closePage();
    }
    closePage();
    return pages;
  } finally {
    host.remove();
  }
}
