import { Image } from 'expo-image';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { images } from '@/constants/images';
import type { PreferenceField } from '@/types/preferences';

type EditableFieldProps = {
  field: Pick<PreferenceField, 'label' | 'placeholder' | 'keyboardType'>;
  value: string;
  isLast: boolean;
  // Wraps long values (e.g. an address) onto more lines, growing the row instead of overflowing it.
  multiline?: boolean;
  // When set, the row is a plain button instead of a text input, so no keyboard opens.
  onPress?: () => void;
  onChange: (value: string) => void;
};

export function EditableField({ field, value, isLast, multiline = false, onChange, onPress }: EditableFieldProps) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [isEditing, setIsEditing] = useState(false);

  if (onPress) {
    return (
      <Pressable className="editable-field" onPress={onPress}>
        <View className={isLast ? 'editable-field__body' : 'editable-field__body editable-field__body--divider'}>
          <Text className="editable-field__label">{field.label}</Text>
          <Text className="editable-field__input">{value || field.placeholder}</Text>
          <Image source={images.pencil} tintColor="#9ca3af" contentFit="contain" style={{ width: 16, height: 16 }} />
        </View>
      </Pressable>
    );
  }

  const bodyClassName = [
    'editable-field__body',
    isLast ? null : 'editable-field__body--divider',
    multiline ? 'editable-field__body--multiline' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Pressable className="editable-field" onPress={() => inputRef.current?.focus()}>
      <View className={bodyClassName}>
        <Text className="editable-field__label">{field.label}</Text>
        <TextInput
          ref={inputRef}
          className={multiline ? 'editable-field__input editable-field__input--multiline' : 'editable-field__input'}
          value={value}
          multiline={multiline}
          // Return still closes the keyboard instead of adding a new line
          submitBehavior={multiline ? 'blurAndSubmit' : undefined}
          textAlignVertical={multiline ? 'center' : undefined}
          onChangeText={onChange}
          placeholder={field.placeholder}
          placeholderTextColor="#6b7280"
          keyboardType={field.keyboardType}
          returnKeyType="done"
          onFocus={() => setIsEditing(true)}
          onBlur={() => setIsEditing(false)}
        />
        {isEditing ? (
          // Clearing keeps focus on the input so the keyboard stays open.
          <Pressable onPress={() => onChange('')} hitSlop={12}>
            <Image source={images.close} tintColor="#9ca3af" contentFit="contain" style={{ width: 16, height: 16 }} />
          </Pressable>
        ) : (
          <Image source={images.pencil} tintColor="#9ca3af" contentFit="contain" style={{ width: 16, height: 16 }} />
        )}
      </View>
    </Pressable>
  );
}
