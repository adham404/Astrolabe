import { getCatalog } from "@/lib/catalog-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const { payload, body } = await getCatalog();
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      // Public data; lets the Expo app read it when it runs in a browser.
      "Access-Control-Allow-Origin": "*",
      // Snapshots are a stopgap, so clients may ask again as soon as they like.
      "Cache-Control": payload.origin === "celestrak" ? "public, max-age=900" : "no-store"
    }
  });
}
