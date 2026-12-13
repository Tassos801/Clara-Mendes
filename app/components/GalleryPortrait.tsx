import type {LineRailEntry} from '~/lib/lineRail';

type Picture = Pick<LineRailEntry, 'image' | 'objectPosition'>;

/** The text beside the mount names the link. The abstract tile stands for all lines. */
export function GalleryPortrait({
  picture,
  index,
}: {
  picture?: Picture;
  index: number;
}) {
  return (
    <span className="gallery-portrait" aria-hidden="true">
      <span className="gallery-portrait__window">
        {picture ? (
          <img
            alt=""
            decoding="async"
            height={picture.image.height}
            loading={index < 2 ? 'eager' : 'lazy'}
            src={picture.image.src}
            style={{objectPosition: picture.objectPosition}}
            width={picture.image.width}
          />
        ) : (
          <svg viewBox="0 0 80 90" fill="none" focusable="false">
            <path fill="#302c26" d="M0 0h80v90H0z" />
            <path fill="#f3e7d0" d="M17 37a23 23 0 0 1 46 0v38H17z" />
            <path fill="#bd4124" d="M40 14a23 23 0 0 1 23 23H40z" />
            <path fill="#234778" d="M17 37h23v38H17z" />
            <path fill="#dca631" d="M40 75V52a23 23 0 0 1 23 23z" />
            <circle cx="28.5" cy="51" r="8" fill="#f3e7d0" />
          </svg>
        )}
      </span>
    </span>
  );
}
