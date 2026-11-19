import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdminModal } from '@/components/AdminModal';
import { EditNameModal } from '@/components/EditNameModal';
import { EditPreferencesModal } from '@/components/EditPreferencesModal';
import { ProfileCard } from '@/components/ProfileCard';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SettingsSection } from '@/components/SettingsSection';
import { SETTINGS_SECTIONS } from '@/data/settings';
import { useAuthStore } from '@/store/auth';
import { useProfileStore } from '@/store/profile';
import type { PreferenceFormId } from '@/types/preferences';

// The Admin button is for testing, so it only shows in development and in Expo Go, not in TestFlight or App Store builds
const SHOW_ADMIN = __DEV__ || Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export default function SettingsScreen() {
  const { top } = useSafeAreaInsets();
  const [activeForm, setActiveForm] = useState<PreferenceFormId>('location');
  const [modalVisible, setModalVisible] = useState(false);
  const [nameModalVisible, setNameModalVisible] = useState(false);
  const [adminModalVisible, setAdminModalVisible] = useState(false);
  const name = useProfileStore((state) => state.name);
  const signOut = useAuthStore((state) => state.signOut);

  const openForm = (form: PreferenceFormId) => {
    setActiveForm(form);
    setModalVisible(true);
  };

  return (
    <View className="settings-screen">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="tab-screen__content" contentContainerStyle={{ paddingTop: top + 16 }}>
        <ScreenHeader title="Settings" subtitle="Update your preferences" />
        <View className="mt-6">
          <ProfileCard name={name} onEdit={() => setNameModalVisible(true)} />
        </View>
        {SETTINGS_SECTIONS.map((section, index) => (
          <SettingsSection key={section.title ?? index} {...section} onSelectForm={openForm} />
        ))}
        <Pressable className="settings-screen__sign-out" onPress={signOut}>
          <Text className="settings-screen__sign-out-label">Sign out</Text>
        </Pressable>
        {/* Testing only: see and delete the accounts saved on this device */}
        {SHOW_ADMIN ? (
          <Pressable className="settings-screen__admin" onPress={() => setAdminModalVisible(true)}>
            <Text className="settings-screen__admin-label">Admin</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <EditPreferencesModal visible={modalVisible} formId={activeForm} onClose={() => setModalVisible(false)} />
      <EditNameModal visible={nameModalVisible} onClose={() => setNameModalVisible(false)} />
      {SHOW_ADMIN ? <AdminModal visible={adminModalVisible} onClose={() => setAdminModalVisible(false)} /> : null}
    </View>
  );
}
