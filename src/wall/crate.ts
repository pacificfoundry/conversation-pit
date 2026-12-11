/**
 * What hangs on the record wall. Edit this list to change the records.
 *
 * Each row is a ledge on the back wall with up to PER_ROW sleeves, top row first.
 * A row either lists albums by artist and title (the room finds each one on
 * Spotify and uses its real cover), or takes albums from the signed-in
 * account's saved Spotify library.
 */

export interface CrateAlbum {
  artist: string;
  title: string;
  year: number;
}

export type CrateRow =
  | { name: string; albums: CrateAlbum[] }
  | { name: string; library: true };

export const PER_ROW = 8;

export const WALL: CrateRow[] = [
  {
    name: '90s hip hop',
    albums: [
      { artist: 'The Notorious B.I.G.', title: 'Ready to Die', year: 1994 },
      { artist: 'Nas', title: 'Illmatic', year: 1994 },
      { artist: 'Wu-Tang Clan', title: 'Enter the Wu-Tang (36 Chambers)', year: 1993 },
      { artist: 'Dr. Dre', title: 'The Chronic', year: 1992 },
      { artist: 'Snoop Dogg', title: 'Doggystyle', year: 1993 },
      { artist: '2Pac', title: 'All Eyez on Me', year: 1996 },
      { artist: 'A Tribe Called Quest', title: 'The Low End Theory', year: 1991 },
      { artist: 'Lauryn Hill', title: 'The Miseducation of Lauryn Hill', year: 1998 },
    ],
  },
  {
    name: '70s soul',
    albums: [
      { artist: 'Marvin Gaye', title: "What's Going On", year: 1971 },
      { artist: 'Stevie Wonder', title: 'Songs in the Key of Life', year: 1976 },
      { artist: 'Curtis Mayfield', title: 'Super Fly', year: 1972 },
      { artist: 'Al Green', title: "Let's Stay Together", year: 1972 },
      { artist: 'Earth, Wind & Fire', title: "That's the Way of the World", year: 1975 },
      { artist: 'Bill Withers', title: 'Still Bill', year: 1972 },
      { artist: 'Aretha Franklin', title: 'Young, Gifted and Black', year: 1972 },
      { artist: 'The Isley Brothers', title: '3 + 3', year: 1973 },
    ],
  },
  { name: 'From your Spotify library', library: true },
];
