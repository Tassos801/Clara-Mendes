import type {ReactNode} from 'react';
import {Link} from 'react-router';
import {InkArrow} from '~/components/InkMark';
import {JumpLink} from '~/components/JumpLink';
import type {PageHeadPicture} from '~/lib/pageHeads';

/** The pages above this one, and this one last. */
export type PageTrail = Array<{label: string; to?: string}>;

/** Works that make a good small drawing: public/images/shop-front/heads. */
export type InkWork =
  | 'anna-atkins'
  | 'hokusai'
  | 'kandinsky'
  | 'monet'
  | 'neo-deco'
  | 'sakai-hoitsu'
  | 'vermeer';

/** Where the blue plane leads: down this page, or to another one. */
export type PlaneLink = {label: string} & (
  {section: string; to?: undefined} | {to: string; section?: undefined}
);

/**
 * The top of a page behind one of the shop's pictures (an artist, a print
 * collection), in the shop's own style: the picture large in black lines, the
 * name on it like a museum's label (beside it on a wide screen), and two
 * planes of colour: what there is and from which price, and the way down to
 * the story, which stands below the products.
 */
export function PageHead({
  children,
  line,
  name,
  picture,
  pieces,
  story,
  trail,
}: {
  /** More than one line: the words get paper of their own on a phone. */
  children?: ReactNode;
  /** One line under the name. */
  line?: ReactNode;
  /** The h1, with its italics. */
  name: ReactNode;
  picture:
    | (PageHeadPicture & {
        alt: string;
        /** The part to keep when it is cropped, as an object-position. */
        focus?: string;
        /** Another cut of the picture for phones and tablets. */
        phone?: string;
        /** The widest screen that gets that cut; tablets too if left out. */
        phoneUpTo?: number;
        sizes?: string;
      })
    | null;
  pieces: {count: ReactNode; from?: string | null};
  story: PlaneLink;
  trail: PageTrail;
}) {
  return (
    <header className={children ? 'ph ph--story' : 'ph'}>
      <Trail trail={trail} />
      <div className="ph-grid">
        <div className="ph-picture" data-ink-picture={picture ? '' : undefined}>
          {picture ? (
            <picture>
              {picture.phone ? (
                <source
                  media={`(max-width: ${picture.phoneUpTo ?? 980}px)`}
                  srcSet={picture.phone}
                />
              ) : null}
              <img
                alt={picture.alt}
                decoding="async"
                // Lowercase: React 18 drops fetchPriority.
                {...{fetchpriority: 'high'}}
                height={picture.height}
                // Two thirds of a wide screen. A phone shows it at its full
                // width, with more dots than the picture needs.
                sizes={picture.sizes ?? '68vw'}
                src={picture.src}
                srcSet={picture.srcSet}
                style={
                  picture.focus ? {objectPosition: picture.focus} : undefined
                }
                width={picture.width}
              />
            </picture>
          ) : null}
        </div>
        <div className="ph-text">
          <h1>{name}</h1>
          {line ? <p>{line}</p> : null}
          {children}
        </div>
        <p className="sf-plane sf-plane--yellow">
          <span>{pieces.count}</span>
          {pieces.from ? <span>from {pieces.from}</span> : null}
        </p>
        <BluePlane link={story} />
      </div>
    </header>
  );
}

/**
 * The top of a page that has no picture (the cart, search, a policy): its
 * name and words on the paper, and the logo's three planes beside them. The
 * yellow one can say something short; the blue one can lead somewhere.
 */
export function WordsHead({
  blue,
  children,
  drawing,
  name,
  trail,
  yellow,
}: {
  blue?: PlaneLink;
  children?: ReactNode;
  /** A work drawn in ink on the yellow plane (app/lib/ink), by its picture's name. */
  drawing?: InkWork;
  name: ReactNode;
  trail?: PageTrail;
  yellow?: ReactNode;
}) {
  return (
    <header className="ph ph--words">
      {trail ? <Trail trail={trail} /> : null}
      <div className="ph-grid">
        <div className="ph-text">
          <h1>{name}</h1>
          {children}
        </div>
        <p
          aria-hidden={yellow ? undefined : true}
          className="sf-plane sf-plane--yellow"
          data-ink-drawing={drawing}
        >
          {yellow ? <span>{yellow}</span> : null}
        </p>
        {blue ? (
          <BluePlane link={blue} />
        ) : (
          <span aria-hidden="true" className="sf-plane sf-plane--blue" />
        )}
        <span aria-hidden="true" className="sf-plane sf-plane--red" />
      </div>
    </header>
  );
}

function Trail({trail}: {trail: PageTrail}) {
  return (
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
  );
}

function BluePlane({link}: {link: PlaneLink}) {
  return link.to === undefined ? (
    <JumpLink className="sf-plane sf-plane--blue" section={link.section}>
      <span>{link.label}</span>
      <InkArrow to="down" />
    </JumpLink>
  ) : (
    <Link className="sf-plane sf-plane--blue" prefetch="intent" to={link.to}>
      <span>{link.label}</span>
      <InkArrow />
    </Link>
  );
}

/** A name the shop writes as it writes its own: the last word in italics. */
export function ItalicEnd({children}: {children: string}) {
  const words = children.trim().split(' ');
  const last = words.pop()!;
  const [, word, stop] = /^(.*?)([.!?]?)$/.exec(last)!;
  return (
    <>
      {words.length ? `${words.join(' ')} ` : null}
      <i>{word}</i>
      {stop}
    </>
  );
}
