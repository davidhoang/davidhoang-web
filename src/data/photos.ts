import type { ImageMetadata } from 'astro';
import bayBridge from '../assets/images/ricoh-griii/bay-bridge.webp';
import bayWaterfront from '../assets/images/ricoh-griii/bay-waterfront.webp';
import coastalWalk from '../assets/images/ricoh-griii/coastal-walk.webp';
import desertPatio from '../assets/images/ricoh-griii/desert-patio.webp';
import desertMoon from '../assets/images/ricoh-griii/desert-moon.webp';

export interface Photo {
  image: ImageMetadata;
  alt: string;
  caption?: string;
  date?: string; // YYYY-MM-DD
  location?: string;
  camera?: string;
}

// Keep the camera on each entry so the feed can include other cameras later.
// Add future images from ../assets/images/ and curate their order here.
export const photos: Photo[] = [
  {
    image: bayBridge,
    alt: 'Bay Bridge spanning the water beneath a hazy blue sky',
    caption: 'Bay Bridge',
    camera: 'Ricoh GR III',
  },
  {
    image: bayWaterfront,
    alt: 'San Francisco waterfront piers with the Bay Bridge in the distance',
    caption: 'Waterfront',
    camera: 'Ricoh GR III',
  },
  {
    image: coastalWalk,
    alt: 'Turquoise surf breaking below a white railing and hillside homes',
    caption: 'Coastal walk',
    camera: 'Ricoh GR III',
  },
  {
    image: desertPatio,
    alt: 'A closed patio umbrella framed by dark walls against desert mountains',
    caption: 'Desert afternoon',
    camera: 'Ricoh GR III',
  },
  {
    image: desertMoon,
    alt: 'Moon above desert boulders and shrubs under a cloud filled sky',
    caption: 'Moon over the rocks',
    camera: 'Ricoh GR III',
  },
];
