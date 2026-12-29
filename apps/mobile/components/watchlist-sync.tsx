import { useUser } from "@clerk/expo";
import { readWatchlist, useViewer } from "@repo/store";
import { useEffect } from "react";

/** Copies the signed-in user's watchlist into the viewer. Must sit inside ClerkProvider. */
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
