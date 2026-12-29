/** Begins the first CelesTrak download at boot so early visitors get live data. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { warmCatalog } = await import("@/lib/catalog-service");
    void warmCatalog();
  }
}
