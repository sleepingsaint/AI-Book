import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SettingsProvider } from "../settings";
import { colors } from "../theme";

export default function Layout() {
  return (
    <SettingsProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.panel },
          headerTintColor: colors.bright,
          contentStyle: { backgroundColor: colors.chat },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="post/[id]" options={{ title: "" }} />
        <Stack.Screen name="topic/[slug]" options={{ title: "" }} />
        <Stack.Screen name="search" options={{ title: "Search" }} />
      </Stack>
    </SettingsProvider>
  );
}
