import { RunwayApp } from "@/components/RunwayApp";
import { getLiveCatalogFromDb } from "@/lib/lookbook-db";

export const dynamic = "force-dynamic";

export default async function Page() {
  try {
    const catalog = await getLiveCatalogFromDb();
    return <RunwayApp initialCatalog={catalog} />;
  } catch (err) {
    console.error("Failed to load lookbook catalog from MongoDB:", err);
    return (
      <RunwayApp
        initialCatalog={null}
        initialError="Unable to load products from MongoDB. Please verify MongoDB is running and try again."
      />
    );
  }
}
