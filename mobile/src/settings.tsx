import { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "settings";

interface Settings {
  showDescriptions: boolean;
  searchPosition: "top" | "bottom";
}

const DEFAULTS: Settings = { showDescriptions: true, searchPosition: "bottom" };

const SettingsContext = createContext<{ settings: Settings; update: (change: Partial<Settings>) => void }>({
  settings: DEFAULTS,
  update: () => {},
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState(DEFAULTS);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => saved && setSettings({ ...DEFAULTS, ...JSON.parse(saved) }))
      .catch(() => {});
  }, []);

  const update = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  };

  return <SettingsContext.Provider value={{ settings, update }}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
