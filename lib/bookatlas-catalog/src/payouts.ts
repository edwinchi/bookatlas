/**
 * Payouts to bank accounts in the United States and Canada, through Wise (2026-12-07). Shared by the server, which
 * checks the details, and the author's payout form, which offers the states and provinces.
 */

export type WiseCountry = 'US' | 'CA';
export const WISE_CURRENCY: Record<WiseCountry, 'USD' | 'CAD'> = { US: 'USD', CA: 'CAD' };

/** Wise payouts start at €25, so the transfer fee never costs more than the commission earned (see fees.test.ts). */
export const MIN_WISE_PAYOUT_CENTS = 2500;

export const US_STATES: [string, string][] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'],
  ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'],
  ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'],
  ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'],
  ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'], ['PR', 'Puerto Rico'],
];

/** Canada's provinces and territories; Quebec shows its French name too. */
export const CA_PROVINCES: [string, string][] = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'],
  ['NS', 'Nova Scotia'], ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'],
  ['QC', 'Quebec / Québec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon'],
];

export const regionsOf = (country: WiseCountry) => (country === 'US' ? US_STATES : CA_PROVINCES);

/** An ABA routing number: nine digits whose weighted sum (3, 7, 1) is a multiple of 10. */
export function validAba(raw: string) {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 9) return null;
  const n = [...d].map(Number);
  const sum = 3 * (n[0]! + n[3]! + n[6]!) + 7 * (n[1]! + n[4]! + n[7]!) + (n[2]! + n[5]! + n[8]!);
  return sum % 10 === 0 ? d : null;
}

/** A US ZIP code (12345 or 12345-6789) or a Canadian postal code (A1A 1A1), in the form Wise expects. */
export function validPostCode(country: WiseCountry, raw: string) {
  const v = raw.trim().toUpperCase();
  if (country === 'US') return /^\d{5}(-\d{4})?$/.test(v) ? v : null;
  const m = /^([A-Z]\d[A-Z])\s?(\d[A-Z]\d)$/.exec(v);
  return m ? `${m[1]} ${m[2]}` : null;
}
