import { useUser } from "@clerk/expo";
import { toggleWatched, useViewer } from "@repo/store";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";

import { ActionButton } from "./action-button";

export function TrackButton({ id }: Readonly<{ id: number }>) {
  const { isLoaded, user } = useUser();
  const router = useRouter();
  const watchlist = useViewer((s) => s.watchlist);
  const [saving, setSaving] = useState(false);
  const watched = watchlist.includes(id);

  if (!isLoaded) {
    return null;
  }
  const toggle = async () => {
    if (!user) {
      router.navigate("/account");
      return;
    }
    setSaving(true);
    try {
      await user.update({
        unsafeMetadata: { ...user.unsafeMetadata, watchlist: toggleWatched(watchlist, id) }
      });
    } catch {
      Alert.alert("Your list was not saved", "Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };
  const label = watched ? "Stop tracking" : "Track this object";
  return (
    <View style={{ marginTop: 16 }}>
      <ActionButton
        label={user ? label : "Sign in to track this object"}
        tone={watched ? "quiet" : "primary"}
        disabled={saving}
        onPress={() => void toggle()}
      />
    </View>
  );
}
