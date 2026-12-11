/**
 * What is on the record wall, row by row (top row first).
 *
 * Edit this file to change the wall. Each album needs a title and artist; add
 * the Spotify album id (the part after open.spotify.com/album/) when you know
 * it. Albums without an id are looked up on Spotify after you sign in.
 *
 * A row with `source: 'saved'` is filled with your saved Spotify albums.
 */

export interface CrateAlbum {
  title: string;
  artist: string;
  year: number;
  /** Spotify album id. */
  id?: string;
}

export interface Crate {
  label: string;
  albums?: CrateAlbum[];
  source?: 'saved';
}

export const SLOTS_PER_ROW = 8;

export const CRATES: Crate[] = [
  {
    label: '90s Hip Hop',
    albums: [
      { title: 'Ready to Die', artist: 'The Notorious B.I.G.', year: 1994, id: '2HTbQ0RHwukKVXAlTmCZP2' },
      { title: 'Illmatic', artist: 'Nas', year: 1994, id: '3kEtdS2pH6hKcMU9Wioob1' },
      { title: 'The Chronic', artist: 'Dr. Dre', year: 1992 },
      { title: 'Enter the Wu-Tang (36 Chambers)', artist: 'Wu-Tang Clan', year: 1993, id: '7otEvlhYLzpqiaxq3dT4Lg' },
      { title: 'The Low End Theory', artist: 'A Tribe Called Quest', year: 1991, id: '1p12OAWwudgMqfMzjMvl2a' },
      { title: 'Reasonable Doubt', artist: 'JAY-Z', year: 1996, id: '3YPK0bNOuayhmSrs0sIIBR' },
      { title: 'Aquemini', artist: 'OutKast', year: 1998, id: '5ceB3rxgXqIRpsOvVzTG28' },
      { title: 'The Miseducation of Lauryn Hill', artist: 'Ms. Lauryn Hill', year: 1998, id: '1BZoqf8Zje5nGdwZhOjAtD' },
    ],
  },
  {
    label: '70s Soul (what they sampled)',
    albums: [
      { title: "What's Going On", artist: 'Marvin Gaye', year: 1971 },
      { title: 'Superfly', artist: 'Curtis Mayfield', year: 1972, id: '5ljIGCRRvS48V4ADzPGav2' },
      { title: 'Hot Buttered Soul', artist: 'Isaac Hayes', year: 1969 },
      { title: "Let's Stay Together", artist: 'Al Green', year: 1972, id: '58eMx3QrTkiRmGGbSz2XL0' },
      { title: 'Still Bill', artist: 'Bill Withers', year: 1972, id: '0sFuW4rH5mFZUjNKnckO3v' },
      { title: 'Mothership Connection', artist: 'Parliament', year: 1975 },
      { title: "That's the Way of the World", artist: 'Earth, Wind & Fire', year: 1975, id: '5tXZfxvr2VaWibD74nw8VL' },
      { title: 'Songs in the Key of Life', artist: 'Stevie Wonder', year: 1976 },
    ],
  },
  { label: 'Your Records', source: 'saved' },
];
