import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import type { ComponentProps } from "react";

import { colors } from "@/lib/theme";

const icon =
  (name: ComponentProps<typeof Ionicons>["name"]) =>
  ({ color, size }: { color: ComponentProps<typeof Ionicons>["color"]; size: number }) => (
    <Ionicons name={name} color={color} size={size} />
  );

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border },
        sceneStyle: { backgroundColor: colors.background }
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Globe", tabBarIcon: icon("planet-outline") }} />
      <Tabs.Screen name="sky" options={{ title: "Sky", tabBarIcon: icon("camera-outline") }} />
      <Tabs.Screen
        name="account"
        options={{ title: "Account", tabBarIcon: icon("person-outline") }}
      />
    </Tabs>
  );
}
