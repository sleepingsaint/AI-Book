import type { ColorValue } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../theme";

function TabIcon({ name, color, size }: { name: keyof typeof Ionicons.glyphMap; color: ColorValue; size: number }) {
  return <Ionicons name={name} size={size} color={String(color)} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.panel },
        headerTintColor: colors.bright,
        tabBarStyle: { backgroundColor: colors.rail, borderTopColor: colors.rail },
        tabBarActiveTintColor: colors.bright,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.chat },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "AI-Book", tabBarLabel: "Blogs", tabBarIcon: (props) => <TabIcon name="newspaper-outline" {...props} /> }}
      />
      <Tabs.Screen name="topics" options={{ title: "Topics", tabBarIcon: (props) => <TabIcon name="pricetags-outline" {...props} /> }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: (props) => <TabIcon name="settings-outline" {...props} /> }} />
    </Tabs>
  );
}
