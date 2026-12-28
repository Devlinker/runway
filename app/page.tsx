import { RunwayApp } from "@/components/RunwayApp";
import { getCatalogSource, getLiveCatalogFromDb } from "@/lib/lookbook-db";

export const dynamic = "force-dynamic";

export default async function Page() {
  try {
    const catalog = await getLiveCatalogFromDb();
    return <RunwayApp initialCatalog={catalog} />;
  } catch (err) {
    console.error("Failed to load lookbook catalog:", err);
    const source = getCatalogSource();
    const message =
      source === "mongodb"
        ? "Unable to load products from MongoDB. Please verify MongoDB is running and try again."
        : source === "remote"
          ? "Unable to load products from the backend API. Please verify the backend URL is reachable and try again."
          : "No catalog data source is configured. Set MONGODB_URI or NEXT_PUBLIC_API_URL in .env.local.";
    return <RunwayApp initialCatalog={null} initialError={message} />;
  }
}
