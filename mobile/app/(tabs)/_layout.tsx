import React from 'react';
import { Tabs, router } from 'expo-router';
import { useLanguage } from '../../context/LanguageContext';
import FloatingTabBar from '../../components/FloatingTabBar';

export default function TabLayout() {
  const { t } = useLanguage();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('tab.dashboard') }}
      />
      <Tabs.Screen
        name="search"
        options={{ title: t('tab.search') }}
      />
      <Tabs.Screen
        name="log"
        options={{
          title: t('tab.log'),
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push({ pathname: '/(tabs)/log', params: { openScanner: 'true' } });
          },
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{ title: 'Progress' }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t('tab.profile') }}
      />
    </Tabs>
  );
}
