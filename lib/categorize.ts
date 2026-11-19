import { CATEGORY_STYLES } from '@/constants/categories';
import { INTEREST_OPTIONS, RELATED_INTERESTS } from '@/data/preferences';
import type { EventCategory } from '@/types/events';

type Category = Exclude<EventCategory, 'Other'>;

const CATEGORIES = Object.keys(CATEGORY_STYLES).filter((category) => category !== 'Other') as Category[];

// Words that point to an interest, on top of its own name and its related interests from the quiz. Covers the top-level
// categories and the sub-niches, since a listing rarely says "Indie Concerts" or "Run Clubs" word for word.
// Source labels are included too (e.g. Eventbrite's "Food & Drink", Ticketmaster's "Arts & Theatre").
const KEYWORDS: Record<string, string[]> = {
  // Top-level categories
  Music: ['concert', 'live music', 'dj', 'band', 'jazz', 'hip hop', 'rock', 'orchestra', 'symphony', 'choir', 'singer', 'album'],
  Food: ['dinner', 'brunch', 'tasting', 'chef', 'cooking', 'restaurant', 'wine', 'beer', 'coffee', 'bakery', 'baking', 'cake', 'supper club', 'food & drink'],
  Outdoors: ['park', 'hike', 'garden', 'gardening', 'kayak', 'outdoor', 'nature', 'birding', 'wildlife', 'waterfront', 'beach', 'picnic'],
  Art: ['gallery', 'exhibition', 'museum', 'painting', 'drawing', 'sculpture', 'ceramics', 'craft', 'visual arts', 'fine art'],
  Fitness: ['workout', 'bootcamp', 'cycling', 'spin', 'pickleball', 'tennis', 'basketball', 'soccer', 'sports', 'hiit', 'strength'],
  Comedy: ['comedian', 'standup', 'stand up', 'sketch'],
  Books: ['book', 'author', 'reading', 'literary', 'writers', 'library'],
  Nightlife: ['party', 'club night', 'rave', 'bar crawl', 'happy hour', 'drinks', 'cocktail', 'cocktails', 'rooftop'],
  Yoga: ['vinyasa'],
  Photography: ['photo', 'photographer', 'camera'],
  Movies: ['film', 'movie', 'cinema', 'screening', 'premiere', 'documentary'],
  Dance: ['dancing', 'bachata', 'tango', 'ballroom'],
  Tech: ['technology', 'developer', 'engineering', 'software', 'coding', 'machine learning', 'agents', 'robotics', 'builders', 'product'],
  Theater: ['theatre', 'play', 'opera', 'cabaret', 'arts & theatre'],
  Wellness: ['mindfulness', 'healing', 'mental health', 'self-care', 'health & wellness'],
  Gaming: ['game', 'games', 'chess', 'mahjong', 'video game', 'd&d'],
  Running: ['run', 'runners', 'run club', '5k', '10k', 'marathon', 'jog'],
  Fashion: ['style', 'designer', 'sample sale'],
  Networking: ['mixer', 'founders', 'professionals', 'career', 'business', 'panel', 'community'],
  Finance: ['investing', 'investor', 'vc', 'venture capital', 'fintech', 'wealth', 'money'],

  // Sub-niches (RELATED_INTERESTS in data/preferences.ts)
  'Trail Running': ['trail run', 'trail race', 'trail runners'],
  Marathons: ['marathon', 'half marathon', 'half-marathon', 'road race'],
  'Run Clubs': ['run club', 'running club', 'group run', 'social run'],
  'Indie Film': ['independent film', 'indie movie', 'arthouse', 'art house'],
  'Film Festivals': ['film festival', 'film fest', 'shorts program'],
  'Horror Screenings': ['horror', 'slasher', 'scary movie', 'creature feature'],
  Investing: ['investor', 'stocks', 'etf'],
  Crypto: ['bitcoin', 'ethereum', 'web3', 'blockchain', 'defi', 'nft'],
  Startups: ['startup', 'founder', 'founders', 'pitch night', 'demo day', 'accelerator', 'venture'],
  'Live Jazz': ['jazz', 'jazz trio', 'jazz quartet', 'big band', 'bebop'],
  'Indie Concerts': ['indie rock', 'indie pop', 'indie band', 'singer-songwriter'],
  Electronic: ['techno', 'house music', 'edm', 'dj set', 'electronica', 'drum and bass', 'dnb', 'rave'],
  'Gallery Openings': ['opening reception', 'gallery opening', 'exhibition opening', 'vernissage', 'private view'],
  'Street Art': ['mural', 'murals', 'graffiti'],
  Pottery: ['ceramics', 'wheel throwing', 'clay', 'handbuilding'],
  'Food Markets': ['food market', 'night market', 'food hall', 'food festival', 'smorgasburg', 'farmers market'],
  'Wine Tasting': ['wine tasting', 'sommelier', 'natural wine', 'winery', 'vino'],
  'Cooking Classes': ['cooking class', 'culinary class', 'pasta making', 'cook along'],
  'Stand-up': ['stand up', 'standup', 'stand-up comedy', 'comedy show', 'comedian'],
  Improv: ['improvised', 'improv show', 'improv jam'],
  'Open Mics': ['open mic', 'open-mic', 'open mike'],
  Climbing: ['climbing gym', 'climb', 'belay'],
  Pilates: ['reformer', 'mat pilates'],
  CrossFit: ['wod', 'crossfit box'],
  Meditation: ['guided meditation', 'meditate', 'zen', 'vipassana'],
  Breathwork: ['breathing workshop', 'pranayama', 'breath work'],
  'Sound Baths': ['sound bath', 'sound healing', 'gong bath', 'singing bowls', 'sound meditation'],
  AI: ['artificial intelligence', 'machine learning', 'llm', 'llms', 'genai', 'generative ai', 'gpt', 'ai agents'],
  Hackathons: ['hackathon', 'hack night', 'buildathon', 'hack day'],
  'Founder Meetups': ['founder', 'founders', 'founder meetup', 'startup meetup'],
  'Career Mixers': ['career fair', 'job fair', 'hiring mixer', 'career mixer', 'recruiting'],
  'Women in Tech': ['women in tech', 'women in stem', 'women engineers', 'women who code', 'girls who code'],
  Broadway: ['broadway show', 'on broadway'],
  'Off-Broadway': ['off broadway', 'off-off-broadway'],
  Musicals: ['musical', 'musical theatre', 'musical theater'],
  'Book Clubs': ['book club', 'reading group', 'book discussion'],
  'Author Talks': ['author talk', 'book launch', 'book signing', 'in conversation with', 'reading and signing'],
  Poetry: ['poet', 'poets', 'poetry reading', 'spoken word', 'poetry slam'],
  'Board Games': ['board game', 'tabletop', 'game night', 'catan'],
  Esports: ['e-sports', 'lan party', 'league of legends', 'valorant', 'smash bros'],
  Trivia: ['trivia night', 'pub quiz', 'quiz night'],
  Hiking: ['hike', 'hikes', 'trail', 'trailhead'],
  Kayaking: ['kayak', 'paddle', 'paddling', 'canoe', 'boathouse'],
  Camping: ['campout', 'campfire', 'campsite'],
  'Rooftop Bars': ['rooftop', 'roof deck', 'rooftop bar', 'skyline bar'],
  'Dance Parties': ['dance party', 'disco', 'silent disco', 'dance night'],
  Karaoke: ['sing along', 'singalong'],
  'Film Photography': ['35mm', 'analog photography', 'darkroom', 'film camera'],
  'Photo Walks': ['photo walk', 'photowalk', 'photography walk'],
  Portraits: ['portrait', 'headshot', 'headshots'],
  Salsa: ['salsa night', 'salsa dancing', 'latin dance'],
  Swing: ['swing dance', 'lindy hop', 'lindy', 'west coast swing'],
  Ballet: ['ballet class', 'ballerina'],
  'Spa Days': ['spa', 'bathhouse', 'sauna', 'massage'],
  'Cold Plunge': ['ice bath', 'cold plunge', 'cold water', 'polar plunge'],
  Vintage: ['vintage market', 'vintage fair', 'retro'],
  Thrifting: ['thrift', 'thrift store', 'flea market', 'clothing swap'],
  'Runway Shows': ['runway', 'fashion show', 'fashion week', 'catwalk'],
  'Stock Picking': ['stocks', 'stock market', 'trading', 'equities'],
  'Real Estate': ['real estate investing', 'landlord', 'housing market'],
  Bouldering: ['boulder', 'bouldering gym'],
  'Rock Climbing': ['rock climb', 'crag', 'outdoor climbing', 'top rope', 'lead climbing'],
  'Day Hikes': ['day hike', 'hike'],
  'Comedy Cellar Shows': ['comedy cellar'],
  Mindfulness: ['mindful', 'mindfulness meditation'],
};

// Every related interest under an interest, following chains like Fitness → Climbing → Bouldering
function relatedTo(interest: string, seen = new Set<string>()): string[] {
  if (seen.has(interest)) return [];
  seen.add(interest);
  return (RELATED_INTERESTS[interest] ?? []).flatMap((related) => [related, ...relatedTo(related, seen)]);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Whole-word match (so "run" doesn't match "brunch"), allowing a plural "s" and either a space or a hyphen between words
const toPattern = (keywords: string[]) => {
  const words = [...new Set(keywords.map((word) => word.toLowerCase().trim()).filter(Boolean))];
  const alternatives = words.map((word) => escape(word).replace(/[- ]/g, '[\\s-]'));
  return new RegExp(`(^|[^a-z0-9])(${alternatives.join('|')})s?(?=$|[^a-z0-9])`, 'gi');
};

// An interest's synonyms: its keywords plus its related interests and their keywords
const synonymsOf = (interest: string) => {
  const key = Object.keys(KEYWORDS).find((name) => name.toLowerCase() === interest.toLowerCase()) ?? interest;
  return [...(KEYWORDS[key] ?? []), ...relatedTo(key).flatMap((related) => [related, ...(KEYWORDS[related] ?? [])])];
};

const CATEGORY_PATTERNS = CATEGORIES.map((category) => ({ category, pattern: toPattern([category, ...synonymsOf(category)]) }));

const countMatches = (pattern: RegExp, text: string) => text.match(pattern)?.length ?? 0;

// A category needs at least this score (one hit in the title or the source's labels, or a few in the description)
// to be one of an event's categories. The best-scoring one is always kept.
const MIN_CATEGORY_SCORE = 2;

// Every category the event fits, best first ('Other' alone when none fit). The title and the source's own labels count
// more than the description. The first is the event's main category, which picks its card color and map pin.
export function categorize(title: string, description: string, sourceCategories: string[]): EventCategory[] {
  const labels = sourceCategories.join(' | ');
  const scored = CATEGORY_PATTERNS.map(({ category, pattern }) => ({
    category,
    score: countMatches(pattern, title) * 3 + countMatches(pattern, labels) * 2 + countMatches(pattern, description),
  }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return ['Other'];
  return scored.filter(({ score }, i) => i === 0 || score >= MIN_CATEGORY_SCORE).map(({ category }) => category);
}

// The top-level category an interest belongs to, e.g. "Bouldering" → Fitness. Null for typed interests the app doesn't know.
export function categoryForInterest(interest: string): Category | null {
  const known = CATEGORIES.find((category) => category.toLowerCase() === interest.toLowerCase());
  if (known) return known;
  return CATEGORIES.find((category) => relatedTo(category).some((related) => related.toLowerCase() === interest.toLowerCase())) ?? null;
}

// True for the broad quiz options (Music, Food, …); sub-niches and typed interests are more specific
const isBroad = (interest: string) => INTEREST_OPTIONS.some((option) => option.toLowerCase() === interest.toLowerCase());

// Interests in the order sources should search for them: specific ones first, since a niche search finds events a
// general feed misses, while broad ones mostly return what the general feed already has. Otherwise keeps the user's order.
export const bySpecificity = (interests: string[]) => [...interests.filter((i) => !isBroad(i)), ...interests.filter(isBroad)];

export type InterestMatcher = {
  interest: string;
  // The interest's own name
  name: RegExp;
  // Its keywords and related interests
  synonyms: RegExp | null;
  // The top-level category it belongs to, and whether it is that category itself (e.g. "Music") or a niche under it
  category: Category | null;
  broad: boolean;
};

// "Book Clubs" → "Book Club", so a listing for one book club counts as naming the interest. Leaves "Fitness" alone.
const singular = (interest: string) => interest.replace(/([^s])s$/i, '$1');

export function interestMatcher(interest: string): InterestMatcher {
  const synonyms = synonymsOf(interest);
  return {
    interest,
    name: toPattern([interest, singular(interest)]),
    synonyms: synonyms.length ? toPattern(synonyms) : null,
    category: categoryForInterest(interest),
    broad: isBroad(interest),
  };
}

// Whether a pattern matches, without the global flag's lastIndex carrying over between calls
export const matches = (pattern: RegExp | null, text: string) => {
  if (!pattern) return false;
  pattern.lastIndex = 0;
  return pattern.test(text);
};
