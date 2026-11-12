// `address` is an optional home address ('' when not given). When set, distances are measured from it instead of the city center.
// `age` (digits) and `gender` (one of GENDER_OPTIONS) are required by the quiz, but '' for users who onboarded before they existed.
// `culture`, `school`, `university` and `company` are optional, comma-separated free text ('' when not given).
export type PreferenceKey =
  | 'location'
  | 'address'
  | 'distance'
  | 'days'
  | 'times'
  | 'interests'
  | 'age'
  | 'gender'
  | 'culture'
  | 'school'
  | 'university'
  | 'company';

export type PreferenceValues = Record<PreferenceKey, string>;

export type PreferenceFormId = 'about' | 'location' | 'availability' | 'interests';

export type PreferenceField = {
  key: PreferenceKey;
  label: string;
  placeholder: string;
  keyboardType?: 'default' | 'numeric';
};

export type PreferenceForm = {
  title: string;
  subtitle: string;
  fields: PreferenceField[];
};
