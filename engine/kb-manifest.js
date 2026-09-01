/**
 * engine/kb-manifest.js
 *
 * The list of knowledge-base files, and the key each is loaded under.
 * Pure data. Both the browser loader and the test loader read this, so the two
 * can never drift apart.
 */
export const KB_FILES = [
  'sources',
  'normalization',
  'input_applicability',
  'chaldean_letters',
  'chaldean_compound_meanings',
  'pythagorean_letters',
  'number_meanings',
  'planetary_rulership',
  'planetary_relationships',
  'chinese_digit_homophones',
  'chinese_81_numbers',
  'chinese_context',
  'lo_shu',
  'business_name_numbers',
  'nakshatras',
  'rashis',
  'astronomy'
];

/** Files whose records must every one carry a `source`, checked by the integrity tests. */
export const SOURCE_REQUIRED = [
  'chaldean_compound_meanings',
  'number_meanings',
  'planetary_rulership',
  'chinese_digit_homophones',
  'chinese_81_numbers',
  'lo_shu',
  'business_name_numbers',
  'rashis'
];
