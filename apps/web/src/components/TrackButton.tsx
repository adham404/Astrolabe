"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import { readWatchlist, toggleWatched, useViewer } from "@repo/store";
import { Button } from "@repo/ui/components/button";
import { useEffect, useState } from "react";

/** Copies the signed-in user's watchlist into the viewer. Rendered only when auth is on. */
export function WatchlistSync() {
  const { user } = useUser();
  const metadata = user?.unsafeMetadata;
  useEffect(() => {
    const { setWatchlist, scope, setScope } = useViewer.getState();
    setWatchlist(readWatchlist(metadata));
    if (!metadata && scope.type === "tracked") {
      setScope({ type: "all" });
    }
  }, [metadata]);
  return null;
}

export function TrackButton({ id }: Readonly<{ id: number }>) {
  const { isLoaded, user } = useUser();
  const watchlist = useViewer((s) => s.watchlist);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const watched = watchlist.includes(id);

  if (!isLoaded) {
    return null;
  }
  if (!user) {
    return (
      <SignInButton mode="modal">
        <Button className="mt-5 w-full">Sign in to track this object</Button>
      </SignInButton>
    );
  }

  const toggle = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await user.update({
        unsafeMetadata: { ...user.unsafeMetadata, watchlist: toggleWatched(watchlist, id) }
      });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      <Button
        className="mt-5 w-full"
        variant={watched ? "secondary" : "default"}
        disabled={saving}
        onClick={() => void toggle()}
      >
        {watched ? "Stop tracking" : "Track this object"}
      </Button>
      {failed && (
        <p role="alert" className="mt-2 text-destructive">
          Your list was not saved. Check your connection and try again.
        </p>
      )}
    </>
  );
}
