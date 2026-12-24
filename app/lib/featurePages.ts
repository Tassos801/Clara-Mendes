// Relative imports keep this module loadable by the plain-Node test runner.
import {
  featurePagePath,
  PERSONALISED_RELEASE_FLAGS,
  SKY_PRODUCT_HANDLE,
} from './catalogFilters.ts';
import {
  DELIVERY_US_BUSINESS_DAYS,
  DISPATCH_WINDOW_BUSINESS_DAYS,
} from './storefrontBasics.ts';
import type {SkyPreset} from './sky/configuratorState.ts';

export type FeaturePicture = {
  src: string;
  srcSet: string;
  width: number;
  height: number;
  alt: string;
  /** Another cut for a phone, as a srcset. */
  phone?: string;
};

/** The srcset of a picture cut for phones by the same script. */
function phoneCut(name: string, widths: number[]) {
  return widths
    .map((width) => `/images/your-sky/${name}.w${width}.jpg ${width}w`)
    .join(', ');
}

/** A picture of scripts/generate-your-sky-images.mjs in its two widths. */
function skyPicture(
  name: string,
  widths: [number, number],
  height: number,
  alt = '',
): FeaturePicture {
  const file = (width: number) => `/images/your-sky/${name}.w${width}.jpg`;
  return {
    src: file(widths[1]),
    srcSet: widths.map((width) => `${file(width)} ${width}w`).join(', '),
    width: widths[1],
    height,
    alt,
  };
}

export type FeaturePage = {
  handle: string;
  path: string;
  navLabel: string;
  title: string;
  description: string;
  hero: {
    eyebrow: string;
    headline: string;
    sub: string;
    priceLine: string;
    /**
     * US buyers (USD market): `{price}` is the cheapest print they can buy, from
     * Shopify. Framed ones don't ship to the US, so it names unframed only.
     */
    usPriceLine?: string;
    cta: string;
    image: {
      src: string;
      alt: string;
      width: number;
      height: number;
      /** Another cut for a phone, as a srcset. */
      phone?: string;
    };
  };
  studio: {eyebrow: string; heading: string; note: string};
  occasions: Array<{
    title: string;
    line: string;
    image: FeaturePicture;
    /** Prefills the design: title, local time and what stands under it. */
    preset: SkyPreset;
  }>;
  /** The brushwork, as close as a nose to the print. */
  closer: {heading: string; body: string; image: FeaturePicture};
  /** One place and date at four hours. */
  hours: {
    heading: string;
    line: string;
    skies: Array<{time: string; name: string; image: FeaturePicture}>;
  };
  /** `usBody` replaces `body` for US buyers (docs/us-market/status.md, A2). */
  how: Array<{title: string; body: string; usBody?: string}>;
  faq: Array<{q: string; a: string}>;
  closing: string;
};

export const YOUR_SKY_PAGE: FeaturePage = {
  handle: SKY_PRODUCT_HANDLE,
  path: '/your-sky',
  navLabel: 'Your Sky',
  title: 'Your Sky — a personalised star map, painted',
  description:
    'The real sky over a place and a moment that matter, painted in brushstrokes that turn around its Moon, planets and stars. Choose the place, date, view and title; printed to order and shipped worldwide.',
  hero: {
    eyebrow: 'Your night sky, painted',
    headline: 'The sky above you, the night it mattered.',
    sub: 'The Moon, the planets and the stars where they stood over your place, at your minute. Painted in brushstrokes that turn around each light, with your own words beneath.',
    priceLine: 'From €35.99 · made to order · unframed or framed',
    usPriceLine: 'From {price} · made to order · unframed',
    cta: 'Paint yours',
    image: {
      // Shown at most 640 CSS px wide.
      src: '/images/your-sky/framed-print.w1280.jpg',
      alt: 'A framed Your Sky print on a sage wall: two people by the water under a painted night sky, titled “Where you said yes”',
      width: 1280,
      height: 800,
      phone: phoneCut('framed-print-phone', [720, 1080]),
    },
  },
  studio: {
    eyebrow: 'Your sky, your print',
    heading: 'Begin with a place and a date.',
    note: 'Your sky is painted as you type. Leave the time as it is for the evening, or set the exact hour.',
  },
  occasions: [
    {
      title: 'The night you met',
      line: 'The city, the date, the hour you still argue about.',
      image: skyPicture('painted-met', [480, 800], 1000),
      preset: {
        title: 'The night we met',
        time: '22:40',
        land: 'water',
        people: 'two',
      },
    },
    {
      title: 'The morning she was born',
      line: 'Her first sky, exactly as it stood over the hospital.',
      image: skyPicture('painted-born', [480, 800], 1000),
      preset: {
        title: 'The morning she was born',
        time: '06:10',
        land: 'hills',
        people: 'family',
      },
    },
    {
      title: 'Where you said yes',
      line: 'The place, the evening, the stars that were watching.',
      image: skyPicture('painted-yes', [480, 800], 1000),
      preset: {
        title: 'Where you said yes',
        time: '20:30',
        land: 'water',
        people: 'two',
      },
    },
  ],
  closer: {
    heading: 'Come closer',
    body: 'Every whirl has something real at its centre: the Moon, a planet or one of the bright stars of that night. The fine lines join the constellations around them.',
    image: {
      ...skyPicture(
        'closeup',
        [800, 1440],
        720,
        'Close view of a print: short yellow and pale blue brushstrokes ring the Moon, and long blue ones flow around the stars beside it',
      ),
      phone: phoneCut('closeup-phone', [720, 1080]),
    },
  },
  hours: {
    heading: 'One place, four hours',
    line: 'Paris on 14 June 2019. Move the hour and the light, the Moon and the stars move with it.',
    skies: [
      {
        time: '01:30',
        name: 'Night',
        image: skyPicture('hour-night', [360, 640], 721),
      },
      {
        time: '05:20',
        name: 'First light',
        image: skyPicture('hour-dawn', [360, 640], 721),
      },
      {
        time: '13:30',
        name: 'Day',
        image: skyPicture('hour-day', [360, 640], 721),
      },
      {
        time: '22:40',
        name: 'Dusk',
        image: skyPicture('hour-dusk', [360, 640], 721),
      },
    ],
  },
  how: [
    {
      title: 'True to the minute',
      body: 'The Moon, the planets and the stars are placed for your minute and your horizon from the Yale Bright Star Catalogue and astronomy-engine. The Moon has the phase it had; it and the brightest stars are painted larger than life.',
    },
    {
      title: 'Printed like the art',
      body: 'Giclée on 200gsm Enhanced Matte Art paper, unframed or in a natural or black classic frame — the same materials as every Clara Mendes print.',
    },
    {
      title: 'Made to order, shipped worldwide',
      body: 'Each sky is printed for you after checkout, dispatched in 2–4 business days and delivered across the EU in 5–10, elsewhere in 7–20. Framed prints ship outside the EU to selected countries; checkout confirms yours.',
      usBody: `Each sky is printed for you after checkout, dispatched in ${DISPATCH_WINDOW_BUSINESS_DAYS} business days and delivered within the US in ${DELIVERY_US_BUSINESS_DAYS}. Framed prints ship to selected countries only; checkout confirms yours.`,
    },
  ],
  faq: [
    {
      q: 'Is it painted by hand?',
      a: 'No. Our own painting program lays the brushstrokes one by one around the real sky of your minute, so each place and time gives a different picture. What you receive is a fine-art print of it: you see the strokes, but the paper is smooth.',
    },
    {
      q: 'Is this the sky that was really there?',
      a: 'Yes, as it stood on a clear night, whatever the weather did. The lights are where they were, above the horizon you look towards. The water, the hills and the people are ours.',
    },
    {
      q: 'Can I choose which way it looks?',
      a: 'Yes. It begins with the brightest view. Drag the picture sideways, or move the slider under it, to look any other way.',
    },
    {
      q: 'Can I set an exact time?',
      a: 'Yes. It begins at 22:00 local time, the evening sky, but any hour works. By day the sky is light, the Sun is painted if you look its way, and the brightest stars are shown where they stood behind it.',
    },
    {
      q: 'Which finish should I choose?',
      a: 'Unframed if you already have a frame or want to choose one later; the natural or black classic frame arrives ready to hang.',
    },
    {
      q: 'Can it be a gift?',
      a: 'It usually is. Add the recipient’s address at checkout and, if you like, a short note in the review step; we print it on a card inside the parcel. The print ships in plain, white-label packaging with no price inside.',
    },
  ],
  closing: 'Begin with a place and a date.',
};

/**
 * Where a feature-page product's old product URL should go, query string
 * intact, or null when the handle has no page or the page is still dark.
 */
export function featurePageRedirect(
  handle: string | null | undefined,
  search: string,
  flags: Record<string, boolean> = PERSONALISED_RELEASE_FLAGS,
) {
  const path = featurePagePath(handle);
  if (!path || !handle || !flags[handle.toLowerCase()]) return null;
  return `${path}${search}`;
}
