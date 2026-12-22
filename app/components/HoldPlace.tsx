import {Component, type RefObject} from 'react';

type HoldPlaceProps = {
  /** The element that must not move on the screen. */
  anchor: RefObject<HTMLElement | null>;
  /** When this changes, something above the element came or went. */
  watch: boolean;
};

/**
 * Keeps one element where it is on the screen when the page above it
 * changes height. The shop's shelves leave once a shopper sorts or filters
 * the list under them; without this they would stand thousands of pixels
 * down the new list. Chrome holds the place on its own in simple cases,
 * other browsers may not.
 *
 * A class, because only getSnapshotBeforeUpdate runs right before the DOM
 * changes. A navigation that sets its own scroll position still wins: the
 * router's ScrollRestoration runs after this.
 */
export class HoldPlace extends Component<HoldPlaceProps> {
  getSnapshotBeforeUpdate(previous: HoldPlaceProps): number | null {
    if (previous.watch === this.props.watch) return null;
    return this.top();
  }

  componentDidUpdate(
    _props: HoldPlaceProps,
    _state: unknown,
    before: number | null,
  ) {
    const after = before === null ? null : this.top();
    if (before === null || after === null || after === before) return;
    window.scrollBy({behavior: 'instant', top: after - before});
  }

  top() {
    return this.props.anchor.current?.getBoundingClientRect().top ?? null;
  }

  render() {
    return null;
  }
}
