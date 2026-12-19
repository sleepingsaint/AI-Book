import { Pressable, type ColorValue } from "react-native";
import { router } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { Ionicons } from "@expo/vector-icons";
import { useSettings } from "../../settings";
import { colors } from "../../theme";

function TabIcon({ name, color, size }: { name: keyof typeof Ionicons.glyphMap; color: ColorValue; size: number }) {
  return <Ionicons name={name} size={size} color={String(color)} />;
}

function SearchButton() {
  return (
    <Pressable onPress={() => router.push("/search")} accessibilityLabel="Search" hitSlop={10} style={{ paddingHorizontal: 16 }}>
      <Ionicons name="search" size={22} color={colors.bright} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const { settings } = useSettings();
  const searchAtBottom = settings.searchPosition === "bottom";
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.panel },
        headerTintColor: colors.bright,
        tabBarStyle: { backgroundColor: colors.rail, borderTopColor: colors.rail },
        tabBarActiveTintColor: colors.bright,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.chat },
        headerRight: searchAtBottom ? undefined : SearchButton,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "AI Book", tabBarLabel: "Blogs", tabBarIcon: (props) => <TabIcon name="newspaper-outline" {...props} /> }}
      />
      <Tabs.Screen name="topics" options={{ title: "Topics", tabBarIcon: (props) => <TabIcon name="pricetags-outline" {...props} /> }} />
      <Tabs.Screen
        name="find"
        options={{
          title: "Search",
          href: searchAtBottom ? undefined : null,
          tabBarIcon: (props) => <TabIcon name="search-outline" {...props} />,
        }}
      />
      <Tabs.Screen name="settings" options={{ title: "Settings", tabBarIcon: (props) => <TabIcon name="settings-outline" {...props} /> }} />
    </Tabs>
  );
}
