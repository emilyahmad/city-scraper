import { AGE_MAX, AGE_MIN } from '@/data/preferences';
import type { EventItem } from '@/types/events';

// Who the user is, as far as matching events goes. Built from the saved preference strings.
export type AudienceProfile = {
  // null when not given (users who onboarded before age was asked)
  age: number | null;
  // One of GENDER_OPTIONS, or '' when not given
  gender: string;
  // Culture, school, university and company terms, e.g. ["Korean", "NYU", "Google"]
  affiliations: string[];
};

// How an event fits the user: `excluded` when it's explicitly not for them, otherwise a score bonus or penalty
export type AudienceFit = { excluded: boolean; score: number };

export const isValidAge = (value: string) => {
  const age = Number(value.trim());
  return /^\d{1,3}$/.test(value.trim()) && age >= AGE_MIN && age <= AGE_MAX;
};

const splitList = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

export function audienceProfile(values: {
  age: string;
  gender: string;
  culture: string;
  school: string;
  university: string;
  company: string;
}): AudienceProfile {
  return {
    age: isValidAge(values.age) ? Number(values.age) : null,
    gender: values.gender.trim(),
    affiliations: [values.culture, values.school, values.university, values.company].flatMap(splitList),
  };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole-word and case-insensitive, so "NYU" doesn't match inside another word
const wholeWord = (term: string) => new RegExp(`(^|[^a-z0-9])${escape(term)}(?=$|[^a-z0-9])`, 'i');

// Explicit age limits are a hard filter, so these only match clear phrasings: "21+", "ages 18+", "21 and over", "must be 21".
// The leading character check keeps prices like "$21+" out (no lookbehind, which the app's JS engine may lack).
const MIN_AGE_PATTERNS = [
  /(?:^|[^$\w.])(18|21)\s*\+/gi,
  /\bages?\s*(\d{2})\s*(?:\+|and\s+(?:over|up|older)|&\s*(?:over|up|older))/gi,
  /(?:^|[^$\w.])(\d{2})\s*(?:and|&)\s*(?:over|up|older)\b/gi,
  /\bmust\s+be\s+(\d{2})\b/gi,
];
// "ages 25-35", "for 20-30 year olds"
const AGE_RANGE_PATTERNS = [
  /\bages?\s*(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\b/gi,
  /\b(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:years?|yrs?)[- ]?olds?\b/gi,
];
// Plausible age limits; anything else is more likely a count or a price
const PLAUSIBLE_MIN_AGE = [16, 70];

// Soft signals, read from the title only, since descriptions often mention groups in passing
const KIDS = /\b(kids?|children'?s?|toddlers?|preschool(?:ers)?|bab(?:y|ies)|tots|storytime|story time)\b/i;
const TEENS = /\b(teens?|teenagers?|high school(?:ers)?|youth)\b/i;
const SENIORS = /\b(seniors?|older adults|retirees|golden age)\b/i;
const YOUNG_PROFESSIONALS = /\byoung professionals?\b/i;
const DECADE_WORDS: Record<string, number> = { twenties: 20, thirties: 30, forties: 40, fifties: 50, sixties: 60 };

const WOMEN = /\b(women'?s?|woman|ladies|girls?|female|femmes?|sisterhood|moms?|mothers?)\b/i;
const MEN = /\b(men'?s?|gentlemen|guys|male|brotherhood|dads?|fathers?)\b/i;
const NONBINARY = /\b(non-?binary|enby|trans|transgender|genderqueer|gender[- ]expansive|queer|lgbtq?\+?|2slgbtq)\b/i;
const WOMEN_ONLY = /\b(women|ladies|girls|female)(?:'s)?[- ]only\b|\bfor (?:women|ladies) only\b|\bwomen[- ]identifying\b/i;
const MEN_ONLY = /\b(men|guys|male)(?:'s)?[- ]only\b|\bfor men only\b/i;

function matchAll(patterns: RegExp[], text: string) {
  return patterns.flatMap((pattern) => [...text.matchAll(pattern)]);
}

function ageFit(age: number, title: string, text: string): AudienceFit {
  for (const match of matchAll(MIN_AGE_PATTERNS, text)) {
    const min = Number(match[1]);
    if (min >= PLAUSIBLE_MIN_AGE[0] && min <= PLAUSIBLE_MIN_AGE[1] && age < min) return { excluded: true, score: 0 };
  }
  for (const match of matchAll(AGE_RANGE_PATTERNS, text)) {
    const [low, high] = [Number(match[1]), Number(match[2])];
    if (low < high && high <= 99 && (age < low || age > high)) return { excluded: true, score: 0 };
  }

  let score = 0;
  if (KIDS.test(title) && age >= 18) score -= 25;
  if (TEENS.test(title)) score += age <= 19 ? 20 : -30;
  if (SENIORS.test(title)) score += age >= 60 ? 20 : age < 50 ? -30 : 0;
  if (YOUNG_PROFESSIONALS.test(title) && age >= 21 && age <= 35) score += 10;

  // "in your 20s and 30s", "Thirties social"
  const decade = Math.floor(age / 10) * 10;
  const decades = [
    ...[...text.matchAll(/\b([2-6]0)'?s\b/g)].map((match) => Number(match[1])),
    ...Object.entries(DECADE_WORDS)
      .filter(([word]) => new RegExp(`\\b${word}\\b`, 'i').test(text))
      .map(([, value]) => value),
  ];
  if (decades.includes(decade)) score += 15;
  return { excluded: false, score };
}

function genderFit(gender: string, title: string, text: string): AudienceFit {
  const womenOnly = WOMEN_ONLY.test(text);
  const menOnly = MEN_ONLY.test(text);
  const welcomesNonbinary = NONBINARY.test(text);
  // A title naming both ("Men's & Women's 5K") isn't aimed at either
  const forWomen = WOMEN.test(title) && !MEN.test(title);
  const forMen = MEN.test(title) && !WOMEN.test(title);

  switch (gender) {
    case 'Woman':
      if (menOnly) return { excluded: true, score: 0 };
      return { excluded: false, score: forWomen ? 15 : forMen ? -40 : 0 };
    case 'Man':
      if (womenOnly) return { excluded: true, score: 0 };
      return { excluded: false, score: forMen ? 15 : forWomen ? -40 : 0 };
    case 'Non-binary':
      if ((womenOnly || menOnly) && !welcomesNonbinary) return { excluded: true, score: 0 };
      return {
        excluded: false,
        score: NONBINARY.test(title) ? 15 : (forWomen || forMen) && !welcomesNonbinary ? -20 : 0,
      };
    default:
      // Not given, or "Prefer not to say": no gender matching
      return { excluded: false, score: 0 };
  }
}

// Events that name one of the user's communities (an alumni meetup, a cultural festival, a company event)
function affiliationScore(affiliations: string[], text: string) {
  const matches = affiliations.filter((term) => term.length >= 2 && wholeWord(term).test(text)).length;
  return matches === 0 ? 0 : Math.min(40 + (matches - 1) * 10, 60);
}

export function audienceFit(event: EventItem, profile: AudienceProfile): AudienceFit {
  const title = event.title;
  const text = `${event.title}\n${event.description}`;
  const age = profile.age === null ? { excluded: false, score: 0 } : ageFit(profile.age, title, text);
  const gender = genderFit(profile.gender, title, text);
  if (age.excluded || gender.excluded) return { excluded: true, score: 0 };
  const affiliations = affiliationScore(profile.affiliations, `${text}\n${event.host}\n${event.venue}`);
  return { excluded: false, score: age.score + gender.score + affiliations };
}

// Why the About You answers can't be saved yet, or null when they can. Shared by the quiz and the settings sheet.
// Missing fields come first, so a typed age moves straight on to the gender; the age's range is checked once both are filled.
export function aboutError({ age, gender }: { age: string; gender: string }) {
  if (!age.trim()) return 'Enter your age';
  if (!gender) return 'Select a gender';
  if (!isValidAge(age)) return `Enter an age from ${AGE_MIN} to ${AGE_MAX}`;
  return null;
}
