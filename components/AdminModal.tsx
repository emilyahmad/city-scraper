import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { SheetModal } from "@/components/SheetModal";
import { images } from "@/constants/images";
import { useAccounts, useAuthStore, type Account } from "@/store/auth";

type AdminModalProps = {
  visible: boolean;
  onClose: () => void;
};

// Testing only: lists every account saved on this device and lets you delete them.
export function AdminModal({ visible, onClose }: AdminModalProps) {
  return (
    <SheetModal visible={visible} onClose={onClose}>
      <AdminSheet onClose={onClose} />
    </SheetModal>
  );
}

function AdminSheet({ onClose }: { onClose: () => void }) {
  const accounts = useAccounts();
  const deleteUser = useAuthStore((state) => state.deleteUser);
  // The account whose delete button was tapped once; a second tap deletes it.
  // Inline instead of Alert.alert, which does nothing on web.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const handleDelete = (account: Account) => {
    if (confirmingId !== account.id) {
      setConfirmingId(account.id);
      return;
    }
    setConfirmingId(null);
    // Deleting the signed-in account signs out, which unmounts settings, so close first
    if (account.signedIn) onClose();
    deleteUser(account.id);
  };

  return (
    <View className="edit-modal__sheet">
      <View className="edit-modal__heading">
        <Text className="edit-modal__title">Admin</Text>
      </View>
      <Text className="edit-modal__subtitle">
        {accounts.length === 1 ? "1 account" : `${accounts.length} accounts`}{" "}
        saved on this device
      </Text>
      <Pressable className="edit-modal__close" onPress={onClose} hitSlop={16}>
        <Image
          source={images.close}
          tintColor="#ffffff"
          contentFit="contain"
          style={{ width: 14, height: 14 }}
        />
      </Pressable>
      {accounts.length === 0 ? (
        <Text className="admin-modal__empty">No accounts yet</Text>
      ) : (
        <ScrollView className="admin-modal__list" showsVerticalScrollIndicator={false}>
          <View className="settings-section__card">
            {accounts.map((account, index) => (
              <AccountRow
                key={account.id}
                account={account}
                isLast={index === accounts.length - 1}
                confirming={confirmingId === account.id}
                onDelete={() => handleDelete(account)}
              />
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

type AccountRowProps = {
  account: Account;
  isLast: boolean;
  confirming: boolean;
  onDelete: () => void;
};

function AccountRow({ account, isLast, confirming, onDelete }: AccountRowProps) {
  const name = account.id.charAt(0).toUpperCase() + account.id.slice(1);
  const status = [account.signedIn && "Signed in", account.onboarded ? "Quiz done" : "Quiz not finished"]
    .filter(Boolean)
    .join(" · ");

  return (
    <View className="settings-row">
      <View className="settings-row__icon bg-emerald-500">
        <Text className="admin-modal__initial">{name.charAt(0)}</Text>
      </View>
      <View className={isLast ? "settings-row__body" : "settings-row__body settings-row__body--divider"}>
        <View className="admin-modal__info">
          <Text className="settings-row__label" numberOfLines={1}>
            {name}
          </Text>
          <Text className="admin-modal__status">{status}</Text>
        </View>
        <Pressable
          className={confirming ? "admin-modal__delete admin-modal__delete--confirm" : "admin-modal__delete"}
          onPress={onDelete}
          hitSlop={8}
          accessibilityLabel={`Delete ${name}`}
        >
          {confirming ? (
            <Text className="admin-modal__delete-label">Delete</Text>
          ) : (
            <Ionicons name="trash-outline" size={18} color="#f87171" />
          )}
        </Pressable>
      </View>
    </View>
  );
}
