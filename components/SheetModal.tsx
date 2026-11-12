import { useEffect, useState, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

type SheetModalProps = {
  visible: boolean;
  onClose: () => void;
  /** Rendered only while the modal is mounted, so its state resets each time the sheet opens */
  children: ReactNode;
};

const ANIMATION_MS = 350;
const CLOSE_MS = 280;
const SHEET_EASING = Easing.bezier(0.32, 0.72, 0, 1);
const DISMISS_DISTANCE = 100;
const DISMISS_VELOCITY = 800;

// Bottom sheet that slides up, with the backdrop fading separately. Drag down or tap outside to close.
export function SheetModal({ visible, onClose, children }: SheetModalProps) {
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);
  const dragY = useSharedValue(0);
  const [mounted, setMounted] = useState(visible);

  // Keep the modal mounted while it slides out; it unmounts once the close animation finishes.
  if (visible && !mounted) setMounted(true);

  useEffect(() => {
    if (visible) {
      dragY.value = 0;
      progress.value = withTiming(1, {
        duration: ANIMATION_MS,
        easing: SHEET_EASING,
      });
    } else {
      progress.value = withTiming(
        0,
        { duration: CLOSE_MS, easing: SHEET_EASING },
        (finished) => {
          if (finished) scheduleOnRN(setMounted, false);
        },
      );
    }
  }, [visible, progress, dragY]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value * (1 - Math.min(dragY.value / height, 1)),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height + dragY.value }],
  }));

  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  // Dragging down moves the sheet with the finger; letting go past the threshold (or flicking) closes it.
  const swipeDown = usePanGesture({
    activeOffsetY: 10,
    failOffsetX: [-20, 20],
    onUpdate: (event) => {
      "worklet";
      dragY.set(Math.max(0, event.translationY));
    },
    onDeactivate: (event) => {
      "worklet";
      if (
        event.translationY > DISMISS_DISTANCE ||
        event.velocityY > DISMISS_VELOCITY
      ) {
        scheduleOnRN(close);
      } else {
        dragY.set(withTiming(0, { duration: 200 }));
      }
    },
  });

  return (
    <Modal
      visible={mounted}
      animationType="none"
      transparent
      onRequestClose={close}
    >
      <GestureHandlerRootView className="flex-1">
        <Animated.View
          style={[
            { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
            backdropStyle,
          ]}
        >
          <Pressable className="edit-modal__backdrop" onPress={close} />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
          className="edit-modal"
        >
          <GestureDetector gesture={swipeDown}>
            <Animated.View className="edit-modal__panel" style={sheetStyle}>
              {mounted ? children : null}
              <View className="edit-modal__fill" pointerEvents="none" />
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}
