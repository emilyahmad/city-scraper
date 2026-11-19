import { Image } from "expo-image";
import { useState } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { AccentGradient } from "@/components/AccentGradient";
import { EditableField } from "@/components/EditableField";
import { SheetModal } from "@/components/SheetModal";
import { images } from "@/constants/images";
import { usePressScale } from "@/hooks/usePressScale";
import { useProfileStore } from "@/store/profile";

type EditNameModalProps = {
  visible: boolean;
  onClose: () => void;
};

const NAME_FIELD = { label: "Name", placeholder: "Your name" };

// Slides up like the preferences sheet, with the backdrop fading separately.
export function EditNameModal({ visible, onClose }: EditNameModalProps) {
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    <SheetModal visible={visible} onClose={onClose}>
      <EditNameSheet onClose={close} />
    </SheetModal>
  );
}

// Mounted fresh each time the modal opens, so the draft always starts from the saved name.
function EditNameSheet({ onClose }: { onClose: () => void }) {
  const saved = useProfileStore((state) => state.name);
  const setName = useProfileStore((state) => state.setName);
  const [draft, setDraft] = useState(saved);
  const { scaleStyle, pressHandlers } = usePressScale();

  const trimmed = draft.trim();
  const empty = !trimmed;
  const showSave = empty || trimmed !== saved;

  const handleSave = () => {
    if (empty) return;
    setName(trimmed);
    onClose();
  };

  return (
    <View className="edit-modal__sheet">
      <View className="edit-modal__heading">
        <Text className="edit-modal__title">Edit Profile</Text>
      </View>
      <Text className="edit-modal__subtitle">
        Change the name shown on your profile
      </Text>
      <Pressable className="edit-modal__close" onPress={onClose} hitSlop={16}>
        <Image
          source={images.close}
          tintColor="#ffffff"
          contentFit="contain"
          style={{ width: 14, height: 14 }}
        />
      </Pressable>
      <View className="settings-section__card mt-6">
        <EditableField
          field={NAME_FIELD}
          value={draft}
          isLast
          onChange={setDraft}
        />
      </View>
      <Animated.View
        style={scaleStyle}
        pointerEvents={showSave ? "auto" : "none"}
      >
        <Pressable
          className={
            empty
              ? "edit-modal__save edit-modal__save--disabled"
              : "edit-modal__save"
          }
          style={{ opacity: showSave ? 1 : 0 }}
          disabled={empty}
          onPress={handleSave}
          {...pressHandlers}
        >
          {!empty && <AccentGradient />}
          <Text className={empty ? "edit-modal__save-label" : "edit-modal__save-label accent-label"}>
            {empty ? "Enter a name" : "Save Changes"}
          </Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
