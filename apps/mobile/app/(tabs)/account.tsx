import { useClerk, useUser } from "@clerk/expo";
import { useHostedAuth } from "@clerk/expo/hosted-auth";
import { useViewer } from "@repo/store";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ActionButton } from "@/components/action-button";
import { SkyGlow } from "@/components/sky-glow";
import { authEnabled } from "@/lib/config";
import { colors } from "@/lib/theme";

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 40 }]}>
      <SkyGlow />
      {authEnabled ? (
        <Account />
      ) : (
        <>
          <Text style={styles.title}>Account</Text>
          <Text style={styles.body}>
            Sign-in is not set up in this build. The globe and the sky view work without it.
          </Text>
        </>
      )}
    </View>
  );
}

function Account() {
  const { isLoaded, user } = useUser();
  const { signOut } = useClerk();
  const { startHostedAuth } = useHostedAuth();
  const router = useRouter();
  const watching = useViewer((s) => s.watchlist.length);
  const [busy, setBusy] = useState(false);

  const attempt = async (action: () => Promise<unknown>, failure: string) => {
    setBusy(true);
    try {
      await action();
    } catch {
      Alert.alert(failure, "Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!isLoaded) {
    return null;
  }
  if (!user) {
    return (
      <>
        <Text style={styles.title}>Track debris</Text>
        <Text style={styles.body}>
          Sign in to keep a list of objects to follow. It is the same list on the website.
        </Text>
        <ActionButton
          label="Sign in or create an account"
          disabled={busy}
          onPress={() => void attempt(startHostedAuth, "Sign-in did not finish")}
        />
      </>
    );
  }

  const confirmDelete = () =>
    Alert.alert(
      "Delete your account?",
      "Your account and tracked objects will be removed. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete account",
          style: "destructive",
          onPress: () => void attempt(async () => user.delete(), "Your account was not deleted")
        }
      ]
    );
  return (
    <>
      <Text style={styles.title}>{user.fullName ?? "Your account"}</Text>
      <Text style={styles.body}>{user.primaryEmailAddress?.emailAddress}</Text>
      <Text style={styles.body}>
        {watching === 0
          ? "You are not tracking anything yet. Select an object and choose Track this object."
          : `You are tracking ${watching} ${watching === 1 ? "object" : "objects"}.`}
      </Text>
      {watching > 0 && (
        <ActionButton
          label="Show them on the globe"
          onPress={() => {
            useViewer.getState().setScope({ type: "tracked" });
            router.navigate("/");
          }}
        />
      )}
      <ActionButton
        label="Sign out"
        tone="quiet"
        disabled={busy}
        onPress={() => void attempt(async () => signOut(), "You are still signed in")}
      />
      <ActionButton label="Delete account" tone="danger" disabled={busy} onPress={confirmDelete} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 24, gap: 16 },
  title: { color: colors.text, fontSize: 28, fontWeight: "700" },
  body: { color: colors.muted, fontSize: 17, lineHeight: 25 }
});
