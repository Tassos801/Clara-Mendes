import type {ReactNode} from 'react';
import {Link} from 'react-router';
import {JumpLink} from '~/components/JumpLink';
import type {PageHeadPicture} from '~/lib/pageHeads';

/**
 * The top of a page behind one of the shop's pictures (an artist, a print
 * collection), in the shop's own style: the picture large in black lines, the
 * name on it like a museum's label (beside it on a wide screen), and two
 * planes of colour: what there is and from which price, and the way down to
 * the story, which stands below the products.
 */
export function PageHead({
  line,
  name,
  picture,
  pieces,
  story,
  trail,
}: {
  /** One line under the name. */
  line: string;
  /** The h1, with its italics. */
  name: ReactNode;
  picture: (PageHeadPicture & {alt: string}) | null;
  pieces: {count: string; from: string | null};
  story: {label: string; section: string};
  /** The pages above this one, and this one last. */
  trail: Array<{label: string; to?: string}>;
}) {
  return (
    <header className="ph">
      <nav aria-label="Breadcrumb" className="ph-trail">
        <ol>
          {trail.map(({label, to}) => (
            <li aria-current={to ? undefined : 'page'} key={label}>
              {to ? (
                <Link prefetch="intent" to={to}>
                  {label}
                </Link>
              ) : (
                label
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="ph-grid">
        <div className="ph-picture">
          {picture ? (
            <img
              alt={picture.alt}
              decoding="async"
              // Lowercase: React 18 drops fetchPriority.
              {...{fetchpriority: 'high'}}
              height={picture.height}
              // Two thirds of a wide screen. A phone shows it at its full
              // width, with more dots than the picture needs.
              sizes="68vw"
              src={picture.src}
              srcSet={picture.srcSet}
              width={picture.width}
            />
          ) : null}
        </div>
        <div className="ph-text">
          <h1>{name}</h1>
          <p>{line}</p>
        </div>
        <p className="sf-plane sf-plane--yellow">
          <span>{pieces.count}</span>
          {pieces.from ? <span>from {pieces.from}</span> : null}
        </p>
        <JumpLink className="sf-plane sf-plane--blue" section={story.section}>
          <span>{story.label}</span>
          <span aria-hidden="true">↓</span>
        </JumpLink>
      </div>
    </header>
  );
}
