import raw from './content.json';

export interface Block {
  meta?: string;
  body: string[];
  bullets?: string[];
  tags?: string[];
  links?: { label: string; url: string }[];
}

export interface Section extends Block {
  title: string;
}

export interface Item extends Block {
  id: string;
  district: string;
  side: 'left' | 'right' | 'end';
  at: number;
  kicker: string;
  title: string;
  sections?: Section[];
  color: string;
  height: number;
  /** Overrides for the footprint (width along the street face, depth away from it). */
  width?: number;
  depth?: number;
  /** 'campus' = multi-building complex on a branch road; 'garage' = walkable garage with vehicles. */
  style?: 'campus' | 'garage';
}

export interface District {
  id: string;
  label: string;
  at: number;
}

export interface Content {
  name: string;
  handle: string;
  role: string;
  location: string;
  intro: string;
  length: number;
  districts: District[];
  items: Item[];
}

export const content = raw as unknown as Content;
