import {useEffect, useRef, useState} from 'react';
import type {CartAttribute} from '~/lib/sky/params';

const EXAMPLE = '/images/your-sky/small.w176.jpg';

/**
 * The customer's own sky beside its cart line, painted from what the line
 * says once the cart is on screen. Shopify only knows one picture for every
 * sky. The painter is fetched when it is needed, not with every page.
 */
export function SkyCartPicture({
  attributes,
}: {
  attributes: ReadonlyArray<{key: string; value?: string | null}>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'waiting' | 'painted' | 'example'>(
    'waiting',
  );
  const key = JSON.stringify(attributes);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let stop = () => {};
    let live = true;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      import('~/lib/sky/paint/cartPicture')
        .then(({paintCartPicture}) => {
          if (!live) return;
          stop = paintCartPicture(
            canvas,
            JSON.parse(key) as CartAttribute[],
            (painted) => {
              if (live) setState(painted ? 'painted' : 'example');
            },
          );
        })
        .catch(() => {
          if (live) setState('example');
        });
    });
    observer.observe(canvas);
    return () => {
      live = false;
      observer.disconnect();
      stop();
    };
  }, [key]);

  return (
    <span className={`cart-line-image cart-line-sky is-${state}`}>
      {state === 'example' ? (
        <img alt="" height={220} src={EXAMPLE} width={176} />
      ) : null}
      <canvas aria-hidden="true" height={220} ref={ref} width={176} />
    </span>
  );
}
