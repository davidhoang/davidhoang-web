// Print artwork uses a 280-unit horizontal grid, independent of the site's
// rotating theme. The same artwork wraps around the book in the detail view.
type Face = 'serif' | 'roman' | 'sans' | 'bold' | 'italic' | 'heavy' | 'mono' | 'script';
type Lettering = [text: string, left: number, width: number, size: number, face: Face, ink: string];

export interface SpineStyle {
  paper: string;
  ink: string;
  face: Face;
  art?: 'left' | 'right';
}

export interface Binding {
  offset: number;
  paper: string;
  print: Lettering[];
  art?: [left: number, width: number];
}

const black = '#171715';
const ivory = '#fff8e8';
const gold = '#f4cf82';

// Use the jacket palette and leave space for a cover detail or publisher mark.
// Long titles get the entire spine. The reader and index always show the byline.
export function typesetSpine(title: string, author: string, publisher?: string, style?: SpineStyle): Binding {
  const { paper, ink, face, art } = style ?? { paper: '#ece5d8', ink: black, face: 'roman' };
  const left = art === 'left' ? 46 : 13;
  const right = art === 'right' ? 234 : publisher === 'Stripe Press' ? 246 : 267;
  const width = right - left;
  const showAuthor = author.length <= 23 && title.length < 25;
  const authorWidth = showAuthor ? Math.min(98, Math.max(64, author.length * 6)) : 0;
  const titleWidth = showAuthor ? width - authorWidth - 12 : width;
  const print: Lettering[] = [
    [face === 'heavy' ? title.toUpperCase() : title, left, titleWidth, title.length < 15 ? 21 : 16, face, ink],
  ];
  if (showAuthor) print.push([author, right - authorWidth, authorWidth, 12, 'sans', ink]);
  return {
    paper, print,
    offset: (title.length * 7 + author.length) % 11 - 5,
    art: art && [art === 'left' ? 0 : 242, 38],
  };
}

export const bindings: Record<string, Binding> = {
  'the-creative-act': {
    offset: -2, paper: '#dbdace',
    print: [['The Creative Act', 36, 135, 18, 'roman', black], ['Rick Rubin', 188, 67, 13, 'roman', black]],
  },
  'ways-of-seeing': {
    offset: 5, paper: '#faf5e7',
    print: [['Ways of Seeing', 13, 122, 17, 'bold', black], ['John Berger', 154, 85, 14, 'bold', black]],
  },
  'working-in-public': {
    offset: 2, paper: '#e53822',
    print: [['WORKING IN PUBLIC', 34, 127, 14, 'bold', ivory], ['Nadia Eghbal', 173, 68, 12, 'sans', ivory]],
  },
  'hackers-and-painters': {
    offset: -4, paper: '#f5f1de', art: [3, 36],
    print: [['HACKERS & PAINTERS', 47, 136, 17, 'heavy', '#132f32'], ['PAUL GRAHAM', 192, 73, 11, 'bold', black]],
  },
  'the-dream-machine': {
    offset: 2, paper: '#233136',
    print: [['The Dream Machine', 18, 150, 19, 'serif', '#ffe4af'], ['M. Mitchell Waldrop', 178, 71, 10, 'serif', ivory]],
  },
  'creative-selection': {
    offset: -3, paper: '#12365a',
    print: [['CREATIVE SELECTION', 15, 150, 14, 'bold', ivory], ['Ken Kocienda', 179, 76, 12, 'sans', ivory]],
  },
  'interaction-of-color': {
    offset: 6, paper: '#f5f0e6',
    print: [['Josef Albers', 15, 60, 11, 'roman', black], ['Interaction of Color', 89, 135, 15, 'serif', black], ['Yale', 244, 22, 10, 'roman', black]],
  },
  'the-humane-interface': {
    offset: -1, paper: '#43566b', art: [1, 35],
    print: [['THE HUMANE INTERFACE', 42, 157, 15, 'serif', ivory], ['Jef Raskin', 208, 49, 12, 'serif', gold]],
  },
  'thinking-in-systems': {
    offset: -4, paper: '#fbf6ef', art: [222, 56],
    print: [['Thinking in Systems', 13, 124, 15, 'roman', black], ['Donella Meadows', 146, 72, 10, 'sans', black]],
  },
  'the-making-of-prince-of-persia': {
    offset: 4, paper: '#2d458d',
    print: [['The Making of Prince of Persia', 12, 147, 14, 'roman', ivory], ['Jordan Mechner', 178, 71, 10, 'mono', ivory]],
  },
  'grid-systems-in-graphic-design': {
    offset: -1, paper: '#f36520',
    print: [['Grid systems', 14, 106, 19, 'bold', black], ['Josef Müller-Brockmann', 136, 108, 11, 'bold', black], ['n', 258, 10, 16, 'heavy', black]],
  },
  'building-simcity': {
    offset: 2, paper: '#372450',
    print: [['Building SimCity', 20, 137, 19, 'bold', '#a7dce6'], ['CHAIM GINGOLD', 167, 76, 11, 'mono', ivory]],
  },

  'the-iliad': {
    offset: 3, paper: '#243469', art: [0, 53],
    print: [['H O M E R', 69, 57, 13, 'serif', gold], ['THE ILIAD', 144, 89, 21, 'serif', ivory]],
  },
  'invisible-cities': {
    offset: -4, paper: '#fcf4e9', art: [226, 51],
    print: [['Italo Calvino', 15, 74, 14, 'script', '#74373a'], ['Invisible Cities', 103, 105, 15, 'serif', black]],
  },
  '1984': {
    offset: 5, paper: '#242321',
    print: [['1 9 8 4', 56, 73, 22, 'roman', ivory], ['G E O R G E   O R W E L L', 150, 107, 11, 'serif', ivory]],
  },
  dune: {
    offset: -1, paper: '#e88730',
    print: [['D U N E', 34, 97, 26, 'heavy', '#192d2c'], ['F R A N K   H E R B E R T', 155, 103, 11, 'bold', '#241c14']],
  },
  'the-stranger': {
    offset: 4, paper: '#f4f1df',
    print: [['The Stranger', 47, 85, 16, 'roman', black], ['ALBERT CAMUS', 150, 76, 11, 'bold', black]],
  },
  'the-great-gatsby': {
    offset: -5, paper: '#22446d',
    print: [['THE GREAT GATSBY', 20, 129, 15, 'roman', gold], ['F. Scott Fitzgerald', 163, 83, 12, 'script', ivory]],
  },
  'brave-new-world': {
    offset: 0, paper: '#d4babe',
    print: [['ALDOUS HUXLEY', 12, 73, 10, 'sans', black], ['BRAVE NEW WORLD', 99, 141, 15, 'italic', '#352032']],
  },
  'the-odyssey': {
    offset: 4, paper: '#24201f', art: [0, 47],
    print: [['H O M E R', 62, 53, 12, 'serif', '#ffb45b'], ['THE ODYSSEY', 125, 112, 17, 'serif', ivory]],
  },
  'kafka-on-the-shore': {
    offset: -3, paper: '#e8d6b7', art: [130, 34],
    print: [['Kafka on the Shore', 11, 111, 15, 'serif', black], ['HARUKI MURAKAMI', 170, 99, 12, 'bold', '#182c5d']],
  },
  'slaughterhouse-five': {
    offset: 4, paper: '#64382d',
    print: [['SLAUGHTERHOUSE-FIVE', 14, 138, 13, 'bold', ivory], ['KURT VONNEGUT', 167, 83, 11, 'bold', gold]],
  },
  'the-left-hand-of-darkness': {
    offset: -5, paper: '#efebdc', art: [239, 41],
    print: [['Ursula K. Le Guin', 10, 79, 12, 'roman', '#7d3031'], ['The Left Hand of Darkness', 98, 134, 13, 'serif', black]],
  },
  'the-hobbit': {
    offset: 1, paper: '#204237',
    print: [['THE HOBBIT', 27, 113, 21, 'serif', gold], ['J.R.R. Tolkien', 163, 86, 15, 'serif', ivory]],
  },

  'daredevil-born-again': {
    offset: 3, paper: '#191819', art: [242, 37],
    print: [['DAREDEVIL', 41, 105, 20, 'italic', '#ff4538'], ['BORN AGAIN', 155, 77, 14, 'heavy', ivory]],
  },
  'akira-vol-1': {
    offset: -3, paper: '#f5efe5', art: [4, 43],
    print: [['AKIRA', 57, 98, 31, 'heavy', '#d71e16'], ['KATSUHIRO OTOMO', 167, 74, 10, 'bold', black], ['1', 254, 9, 20, 'heavy', black]],
  },
  'saga-vol-1': {
    offset: 4, paper: '#f7f5e9',
    print: [['Saga', 34, 55, 22, 'sans', '#b4380a'], ['V A U G H A N   •   S T A P L E S', 110, 130, 10, 'sans', black], ['1', 255, 7, 15, 'bold', black]],
  },
  watchmen: {
    offset: -1, paper: '#f6ce19',
    print: [['WATCHMEN', 41, 120, 24, 'heavy', black], ['MOORE   GIBBONS', 176, 62, 10, 'heavy', black]],
  },
  'spider-man-blue': {
    offset: -3, paper: '#a6cce3', art: [243, 35],
    print: [['SPIDER-MAN', 42, 101, 17, 'italic', '#9d1512'], ['BLUE', 147, 41, 16, 'heavy', '#123858'], ['LOEB  SALE', 194, 44, 9, 'bold', black]],
  },
  'batman-year-one': {
    offset: 4, paper: '#a62226', art: [218, 62],
    print: [['BATMAN', 39, 87, 20, 'heavy', ivory], ['Y E A R   O N E', 139, 70, 12, 'bold', ivory]],
  },
  'the-sandman-vol-1': {
    offset: 1, paper: '#211c27', art: [0, 39],
    print: [['THE SANDMAN', 54, 115, 18, 'serif', '#e1c5e8'], ['Neil Gaiman', 183, 60, 13, 'serif', ivory], ['I', 257, 6, 16, 'serif', gold]],
  },
  'the-incal': {
    offset: -2, paper: '#f4c336', art: [225, 53],
    print: [['THE INCAL', 20, 93, 20, 'heavy', '#103751'], ['Jodorowsky • Mœbius', 121, 96, 11, 'bold', black]],
  },
  'hawkeye-vol-1': {
    offset: 4, paper: '#f6f3ea',
    print: [['hawkeye', 44, 90, 19, 'bold', '#211e27'], ['FRACTION   AJA', 151, 75, 10, 'bold', '#593974']],
  },
  'the-complete-maus': {
    offset: -5, paper: '#262627', art: [207, 42],
    print: [['MAUS', 20, 89, 25, 'heavy', '#fe4334'], ['art spiegelman', 119, 78, 13, 'script', ivory]],
  },
  'all-star-superman': {
    offset: 2, paper: '#37629c', art: [231, 47],
    print: [['ALL★STAR SUPERMAN', 38, 119, 16, 'italic', '#ffdf66'], ['MORRISON  QUITELY', 164, 63, 9, 'bold', ivory]],
  },
  'hellboy-seed-of-destruction': {
    offset: -2, paper: '#b3221d', art: [0, 45],
    print: [['HELLBOY', 54, 89, 20, 'heavy', ivory], ['SEED OF DESTRUCTION', 155, 96, 11, 'heavy', ivory]],
  },
};
