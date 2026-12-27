// How Genie, the assistant, does in whole conversations. The numbers are those of the README; a test compares them.
export const RUN = { day: '26 December 2026', version: 'f665ffa' };
export const SETS = [
  { name: 'The dataset’s own requests', of: 40, genie: 38, withoutAi: 40 },
  { name: 'Suggestions on the first page', of: 18, genie: 17, withoutAi: 18 },
  { name: 'Hard ones: Hindi, “anything but biryani”', of: 22, genie: 22, withoutAi: 18 },
  { name: 'Changes of mind: “make it one”', of: 18, genie: 17, withoutAi: 5 },
  { name: 'New wordings, after fixes', of: 139, genie: 137, withoutAi: 76 },
];
/** The first time Genie saw each of the six sets of new wordings. */
export const FIRST_TRIES = { passed: 120, of: 139 };
export const TOTAL = {
  passed: SETS.reduce((sum, set) => sum + set.genie, 0),
  of: SETS.reduce((sum, set) => sum + set.of, 0),
};
