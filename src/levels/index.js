// Every page of every issue, in reading order. Add a page by adding an object
// to one of the issue files (or a new file listed here).
import issue1 from './issue1.js';
import issue2 from './issue2.js';
import issue3 from './issue3.js';
import issue4 from './issue4.js';

export const ISSUES = [
  { n: 1, title: 'First Pressing', blurb: 'Two inks, one page.', pages: issue1 },
  { n: 2, title: 'Stamp Club', blurb: 'Stamps, wet ink, staples and rollers.', pages: issue2 },
  { n: 3, title: 'Halftone Weather', blurb: 'Crumbling dots, folds and the paper cutter.', pages: issue3 },
  { n: 4, title: 'Back Matter', blurb: 'Turn the page and the inks swap.', pages: issue4 },
];

export const ALL_LEVELS = ISSUES.flatMap((is) => is.pages);
export const BONUS_COST = 16; // registration marks in an issue to unlock its misprint page
