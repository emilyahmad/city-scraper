import { Pressable, Text, View } from 'react-native';

import { AccentGradient } from '@/components/AccentGradient';
import { EditableField } from '@/components/EditableField';
import { GENDER_OPTIONS, PREFERENCE_FORMS } from '@/data/preferences';
import type { PreferenceKey, PreferenceValues } from '@/types/preferences';

type AboutKey = 'age' | 'gender' | 'culture' | 'school' | 'university' | 'company';

type AboutFieldsProps = {
  values: Pick<PreferenceValues, AboutKey>;
  onChange: (values: Partial<PreferenceValues>) => void;
};

const fieldFor = (key: PreferenceKey) => PREFERENCE_FORMS.about.fields.find((field) => field.key === key)!;
const AGE_FIELD = fieldFor('age');
const OPTIONAL_FIELDS = (['culture', 'school', 'university', 'company'] as const).map(fieldFor);

// The About You answers, used by both the quiz step and the settings sheet: age and gender (required), then optional communities.
export function AboutFields({ values, onChange }: AboutFieldsProps) {
  return (
    <View>
      <View className="settings-section__card">
        <EditableField
          field={AGE_FIELD}
          value={values.age}
          isLast
          // Digits only, so the value is always a whole number of years
          onChange={(age) => onChange({ age: age.replace(/\D/g, '').slice(0, 3) })}
        />
      </View>
      <Text className="about-fields__label">Gender</Text>
      <View className="about-fields__choices">
        {GENDER_OPTIONS.map((option) => {
          const isSelected = values.gender === option;
          return (
            <Pressable
              key={option}
              className={isSelected ? 'interest-chip interest-chip--selected' : 'interest-chip'}
              onPress={() => onChange({ gender: option })}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
            >
              {isSelected && <AccentGradient />}
              <Text className={isSelected ? 'interest-chip__label accent-label' : 'interest-chip__label'}>{option}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text className="about-fields__label">Optional</Text>
      <View className="settings-section__card">
        {OPTIONAL_FIELDS.map((field, index) => (
          <EditableField
            key={field.key}
            field={field}
            value={values[field.key as AboutKey]}
            isLast={index === OPTIONAL_FIELDS.length - 1}
            onChange={(value) => onChange({ [field.key]: value })}
          />
        ))}
      </View>
    </View>
  );
}
