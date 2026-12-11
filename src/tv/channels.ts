/**
 * Pit TV channel lineup.
 *
 * Every tape is a public-domain film from the Internet Archive's Prelinger
 * collection. Durations come from the Archive's `runtime` field and are what the
 * schedule uses, so every guest computes the same schedule without a server.
 * The actual video file is resolved at play time from the Archive's metadata API.
 *
 * To add a tape: append { id, title, year, duration } where id is the Archive
 * identifier (the part after archive.org/details/).
 */

export interface Tape {
  /** Internet Archive identifier. */
  id: string;
  title: string;
  year?: number;
  /** Seconds. Used for scheduling. */
  duration: number;
}

export interface Channel {
  number: string;
  name: string;
  tapes: Tape[];
  /** Commercial reels sliced into breaks between tapes. */
  breakReels: Tape[];
  /** Seconds of commercials after each tape. 0 disables breaks. */
  breakLength: number;
}

const mmss = (s: string): number => {
  const parts = s.split(':').map(Number);
  return parts.reduce((acc, p) => acc * 60 + p, 0);
};

const COMMERCIALS: Tape[] = [
  { id: 'ClassicT1948', title: 'Classic Television Commercials (Part I)', year: 1948, duration: mmss('8:52') },
  { id: 'Televisi1960', title: 'Television Commercials (1950s-1960s)', year: 1950, duration: mmss('24:54') },
];

export const CHANNELS: Channel[] = [
  {
    number: '04',
    name: 'Classroom',
    breakLength: 75,
    breakReels: COMMERCIALS,
    tapes: [
      { id: 'DuckandC1951', title: 'Duck and Cover', year: 1951, duration: mmss('9:15') },
      { id: 'Sniffles1955', title: 'Sniffles and Sneezes', year: 1955, duration: mmss('9:43') },
      { id: 'HowtoBeW1949', title: 'How to Be Well Groomed', year: 1949, duration: mmss('10:06') },
      { id: 'GoodEati1951', title: 'Good Eating Habits', year: 1951, duration: mmss('9:45') },
      { id: 'Exercise1949', title: 'Exercise and Health', year: 1949, duration: mmss('9:50') },
      { id: 'WhyPlayL1949', title: 'Why Play Leap Frog?', year: 1949, duration: mmss('9:39') },
      { id: 'Sleepfor1950', title: 'Sleep for Health', year: 1950, duration: mmss('10:44') },
      { id: '122Eyes1950', title: '122 Eyes', year: 1950, duration: mmss('10:00') },
    ],
  },
  {
    number: '07',
    name: 'Tomorrowland',
    breakLength: 75,
    breakReels: COMMERCIALS,
    tapes: [
      { id: 'Designfo1956', title: 'Design for Dreaming', year: 1956, duration: mmss('9:16') },
      { id: 'isforAto1953', title: 'A is for Atom', year: 1953, duration: mmss('14:26') },
      { id: 'GoingPla1948', title: 'Going Places', year: 1948, duration: mmss('8:33') },
      { id: 'HowtoGoP1954', title: 'How to Go Places', year: 1954, duration: mmss('10:40') },
      { id: 'Achievem1955', title: 'Achievement USA', year: 1955, duration: mmss('10:45') },
      { id: 'FromtheG1954', title: 'From the Ground Up', year: 1954, duration: mmss('18:31') },
    ],
  },
];
