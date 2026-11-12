import type { PreferenceForm, PreferenceFormId } from '@/types/preferences';

export const PREFERENCE_FORMS: Record<PreferenceFormId, PreferenceForm> = {
  about: {
    title: 'About You',
    subtitle: 'Helps match events to your age group and communities',
    // Gender has no text field (it's picked from GENDER_OPTIONS), but is listed so the sheet notices changes to it.
    fields: [
      { key: 'age', label: 'Age', placeholder: 'Required', keyboardType: 'numeric' },
      { key: 'gender', label: 'Gender', placeholder: 'Required' },
      { key: 'culture', label: 'Culture', placeholder: 'American' },
      { key: 'school', label: 'School', placeholder: 'High School' },
      { key: 'university', label: 'University', placeholder: 'NYU' },
      { key: 'company', label: 'Company', placeholder: 'Apple' },
    ],
  },
  location: {
    title: 'Location & Distance',
    subtitle: 'Where you live and a commutable distance for events',
    fields: [
      // Optional. Listed first, since picking one fills in the city.
      { key: 'address', label: 'Address', placeholder: 'Optional' },
      { key: 'location', label: 'Location', placeholder: 'Enter a city' },
      { key: 'distance', label: 'Distance (miles)', placeholder: '5' },
    ],
  },
  availability: {
    title: 'Availability',
    subtitle: 'Which days and times you are free for events',
    fields: [
      { key: 'days', label: 'Days', placeholder: 'Fri, Sat, Sun' },
      { key: 'times', label: 'Time of day', placeholder: 'Morning, Evening' },
    ],
  },
  interests: {
    title: 'Interests',
    subtitle: 'Tap or search for the topics you want to see events for',
    fields: [{ key: 'interests', label: 'Interests', placeholder: 'Music, Food, Outdoors' }],
  },
};

export const GENDER_OPTIONS = ['Woman', 'Man', 'Non-binary', 'Prefer not to say'];

export const AGE_MIN = 13;
export const AGE_MAX = 120;

export const DISTANCE_MIN = 5;
export const DISTANCE_MAX = 30;
export const DISTANCE_STEP = 5;

export const DAYS =['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const INTEREST_OPTIONS = [
  'Music',
  'Food',
  'Outdoors',
  'Art',
  'Fitness',
  'Comedy',
  'Books',
  'Nightlife',
  'Yoga',
  'Photography',
  'Movies',
  'Dance',
  'Tech',
  'Theater',
  'Wellness',
  'Gaming',
  'Running',
  'Fashion',
  'Networking',
  'Finance',
];

/** Similar interests and sub-niches that get suggested when an interest is selected */
export const RELATED_INTERESTS: Record<string, string[]> = {
  Running: ['Trail Running', 'Marathons', 'Run Clubs'],
  Movies: ['Indie Film', 'Film Festivals', 'Horror Screenings'],
  Finance: ['Investing', 'Crypto', 'Startups'],
  Music: ['Live Jazz', 'Indie Concerts', 'Electronic'],
  Art: ['Gallery Openings', 'Street Art', 'Pottery'],
  Food: ['Food Markets', 'Wine Tasting', 'Cooking Classes'],
  Comedy: ['Stand-up', 'Improv', 'Open Mics'],
  Fitness: ['Climbing', 'Pilates', 'CrossFit'],
  Yoga: ['Meditation', 'Breathwork', 'Sound Baths'],
  Tech: ['AI', 'Hackathons', 'Startups'],
  Networking: ['Founder Meetups', 'Career Mixers', 'Women in Tech'],
  Theater: ['Broadway', 'Off-Broadway', 'Musicals'],
  Books: ['Book Clubs', 'Author Talks', 'Poetry'],
  Gaming: ['Board Games', 'Esports', 'Trivia'],
  Outdoors: ['Hiking', 'Kayaking', 'Camping'],
  Nightlife: ['Rooftop Bars', 'Dance Parties', 'Karaoke'],
  Photography: ['Film Photography', 'Photo Walks', 'Portraits'],
  Dance: ['Salsa', 'Swing', 'Ballet'],
  Wellness: ['Spa Days', 'Sound Baths', 'Cold Plunge'],
  Fashion: ['Vintage', 'Thrifting', 'Runway Shows'],
  Investing: ['Stock Picking', 'Real Estate'],
  Climbing: ['Bouldering', 'Rock Climbing'],
  Hiking: ['Day Hikes', 'Camping'],
  'Stand-up': ['Comedy Cellar Shows', 'Open Mics'],
  Meditation: ['Breathwork', 'Mindfulness'],
};

/** Every interest the app knows about, for the interest search: the main options plus all their related interests */
export const ALL_INTERESTS = [
  ...new Set([...INTEREST_OPTIONS, ...Object.keys(RELATED_INTERESTS), ...Object.values(RELATED_INTERESTS).flat()]),
];
