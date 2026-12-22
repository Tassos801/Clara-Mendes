import type {ComponentProps, MouseEvent} from 'react';
import {Link, useLocation} from 'react-router';

/**
 * A link to a section of the page the visitor is on. Don't use a plain
 * `<a href="#x">` for this: the router takes the browser's own jump for a
 * step through the history and puts the page back to a height it remembers,
 * so the link works once and then stops, or lands somewhere else. The
 * router's link scrolls to the section every time. The query string stays,
 * so nothing loads again.
 */
export function JumpLink({
  section,
  onClick,
  ...props
}: {section: string} & Omit<ComponentProps<typeof Link>, 'to'>) {
  const {search} = useLocation();
  return (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && staysOnPage(event)) focusSection(section);
      }}
      to={{hash: `#${section}`, search}}
    />
  );
}

/** Not a click that opens a new tab or window. */
function staysOnPage(event: MouseEvent) {
  return (
    event.button === 0 &&
    !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
  );
}

/**
 * The browser's own jump also moves the keyboard there, so the next Tab goes
 * into the section and a screen reader reads on from it. The router's link
 * only scrolls. The section takes the focus without a ring, and gives back
 * what was added once the focus moves on.
 */
function focusSection(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  if (!section.hasAttribute('tabindex')) {
    section.tabIndex = -1;
    section.style.outline = 'none';
    section.addEventListener(
      'blur',
      () => {
        section.removeAttribute('tabindex');
        section.style.outline = '';
      },
      {once: true},
    );
  }
  section.focus({preventScroll: true});
}
