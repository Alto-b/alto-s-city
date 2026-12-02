import raw from './content.json';

export interface Block {
  meta?: string;
  /** Optional short case study in your own words (problem, approach, outcome): shown on the page when present. */
  story?: { problem?: string; approach?: string; outcome?: string };
  /** A layered stack diagram (UI → state → data), drawn from the project's listed technologies. */
  stack?: { layer: string; tech: string }[];
  body: string[];
  bullets?: string[];
  tags?: string[];
  links?: { label: string; url: string }[];
}

export interface Section extends Block {
  title: string;
}

export interface Zone extends Block {
  id: string;
  kicker: string;
  title: string;
  /** The full registered name, shown as the heading in text views; `title` stays the short brand used on the building. */
  full?: string;
  sections?: Section[];
}

export interface Item extends Block {
  id: string;
  district: string;
  /** Which road frame the building stands on (see scene/layout.ts). */
  road: string;
  side: 'left' | 'right' | 'end';
  /** Distance along that road. */
  at: number;
  kicker: string;
  title: string;
  /** The full registered name, shown as the heading in text views; `title` stays the short brand used on the building. */
  full?: string;
  sections?: Section[];
  /** Rooms of a walkable building; the card follows the room you stand in. */
  zones?: Zone[];
  color: string;
  height: number;
  /** Overrides for the footprint (width along the street face, depth away from it). */
  width?: number;
  depth?: number;
  /** 'campus' = multi-building complex on a branch road; 'home' = walkable house + garage with room zones; 'college' = gated campus with a quad at the end of a road. */
  style?: 'campus' | 'home' | 'college';
  /** A brand theme applied to an ordinary building. */
  theme?: 'gostops' | 'office' | 'studio' | 'lab';
}

export interface District {
  id: string;
  label: string;
  /** Position along the loop for the map, 0..1 (clockwise from the start). */
  p: number;
}

export interface Content {
  name: string;
  handle: string;
  role: string;
  location: string;
  intro: string;
  links: { label: string; url: string }[];
  focus: string[];
  /** The personal 'Beyond code' section on the page: short first-person paragraphs. */
  beyond?: string[];
  /** Guided tour stops: an item id and a one-line caption. */
  tour: { item: string; caption: string }[];
  districts: District[];
  items: Item[];
}

export const content = raw as unknown as Content;
