import { ClerkProvider } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { ArchivoBlack_400Regular, useFonts } from "@expo-google-fonts/archivo-black";
import { useViewer } from "@repo/store";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { WatchlistSync } from "@/components/watchlist-sync";
import { authEnabled, CATALOG_URL, CLERK_KEY } from "@/lib/config";
import { colors } from "@/lib/theme";

const REFRESH_MS = 2 * 3_600_000;
const SNAPSHOT_RETRY_MS = 60_000;

export default function RootLayout() {
  useFonts({ ArchivoBlack_400Regular });
  const load = useViewer((s) => s.load);
  const origin = useViewer((s) => s.origin);
  useEffect(() => {
    void load(CATALOG_URL);
  }, [load]);
  useEffect(() => {
    const timer = setInterval(
      () => void load(CATALOG_URL),
      origin === "snapshot" ? SNAPSHOT_RETRY_MS : REFRESH_MS
    );
    return () => clearInterval(timer);
  }, [load, origin]);

  const screens = (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style="light" />
      {authEnabled ? (
        <ClerkProvider publishableKey={CLERK_KEY} tokenCache={tokenCache}>
          <WatchlistSync />
          {screens}
        </ClerkProvider>
      ) : (
        screens
      )}
    </GestureHandlerRootView>
  );
}
