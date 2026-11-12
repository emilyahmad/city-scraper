import { Ionicons } from '@expo/vector-icons';
import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';

type MapSearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  onFocusChange: (focused: boolean) => void;
  // Shows the × button, which clears the text and closes the search
  active: boolean;
  onClose: () => void;
};

export function MapSearchBar({ value, onChangeText, onFocusChange, active, onClose }: MapSearchBarProps) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const close = () => {
    inputRef.current?.blur();
    onClose();
  };

  return (
    <View className="map-search">
      <Ionicons name="search" size={18} color="#9ca3af" />
      <TextInput
        ref={inputRef}
        className="map-search__input"
        value={value}
        onChangeText={onChangeText}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        placeholder="Search events"
        placeholderTextColor="#6b7280"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Search events"
      />
      {active ? (
        <Pressable onPress={close} hitSlop={12} accessibilityLabel="Close search">
          <Ionicons name="close-circle" size={18} color="#9ca3af" />
        </Pressable>
      ) : null}
    </View>
  );
}
