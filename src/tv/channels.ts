/**
 * Pit TV channel lineup.
 *
 * Every tape is a public-domain film on the Internet Archive: the Prelinger
 * collection, the Drive-In Movie Ads collection, and Fleischer cartoons whose
 * copyrights lapsed. Each id was checked on 15 Dec 2026 for a public-domain licence
 * and an MP4 file. Durations are the MP4's own length and are what the schedule
 * uses, so every guest computes the same schedule without a server.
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
    number: '02',
    name: 'Cartoons',
    breakLength: 60,
    breakReels: COMMERCIALS,
    tapes: [
      { id: 'superman_1941', title: 'Superman', year: 1941, duration: mmss('10:20') },
      { id: 'Popeye_meetsSinbadtheSailor', title: 'Popeye the Sailor Meets Sindbad the Sailor', year: 1936, duration: mmss('16:06') },
      { id: 'mechanical_monsters_1941', title: 'The Mechanical Monsters', year: 1941, duration: mmss('10:10') },
      { id: 'billion_dollar_limited_ipod', title: 'Billion Dollar Limited', year: 1942, duration: mmss('8:29') },
    ],
  },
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
  {
    number: '09',
    name: 'Drive-In',
    breakLength: 0,
    breakReels: [],
    tapes: [
      { id: 'Drive-inIntermission5', title: 'Drive-In Intermission', duration: mmss('10:33') },
      { id: 'DriveInIntermission14', title: 'Drive-In Intermission', duration: mmss('6:27') },
      { id: 'Drive-inIntermission23', title: 'Drive-In Intermission', duration: mmss('10:19') },
      { id: 'DriveInIntermission20', title: 'Drive-In Intermission: The Full Show', duration: mmss('16:59') },
    ],
  },
  {
    number: '11',
    name: 'Newsreel',
    breakLength: 0,
    breakReels: [],
    tapes: [
      { id: 'FirstPri1957', title: 'First Private Atom Power Plant Opens', year: 1957, duration: mmss('0:54') },
      { id: 'Internat1950', title: 'International Frog Jump at Angels Camp', duration: mmss('0:59') },
      { id: 'GuideDog1950', title: 'Guide Dogs for the Blind', duration: mmss('1:02') },
      { id: 'HatsinRi1950', title: 'Hats in Ring: Knowland, Knight Declare Candidacy', duration: mmss('0:49') },
      { id: 'RenoRode1950', title: 'Reno Rodeo', duration: mmss('1:19') },
      { id: 'KnifeThr1950', title: 'Knife-Thrower and Children', duration: mmss('1:03') },
      { id: 'LargestR1950', title: 'Largest Radio Transmitter Is Dedicated', duration: mmss('0:53') },
      { id: 'UnionSqu1950', title: 'Union Square, San Francisco Fashion Show', duration: mmss('0:41') },
      { id: 'DreamHos1950', title: 'Dream Hospital', duration: mmss('1:26') },
    ],
  },
  {
    number: '13',
    name: 'Jukebox',
    breakLength: 0,
    breakReels: [],
    // Soundies: three-minute music films made for the Panoram, a jukebox with a screen.
    tapes: [
      { id: 'SoundieA', title: 'I Don\'t Want to Walk Without You', duration: mmss('3:01') },
      { id: 'SoundieB', title: 'Sweet Sue (Just You)', duration: mmss('3:09') },
      { id: 'LampOfMemory', title: 'Lamp of Memory', year: 1944, duration: mmss('2:47') },
      { id: 'SoundieF', title: 'Reg Kehoe and His Marimba Queens', duration: mmss('2:24') },
      { id: 'SoundieC', title: 'Row Row Row', duration: mmss('2:35') },
      { id: 'soundie_12', title: 'Hollywood Boogie', year: 1946, duration: mmss('2:32') },
      { id: 'SoundieP', title: 'Once in a While', year: 1941, duration: mmss('2:52') },
      { id: 'SoundieI', title: 'In a Shanty in Old Shanty Town', duration: mmss('2:25') },
    ],
  },
];
