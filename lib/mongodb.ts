import { MongoClient, type Db } from "mongodb";

const globalForMongo = globalThis as typeof globalThis & {
  __runwayMongoClientPromise?: Promise<MongoClient>;
  __runwayMongoUri?: string;
};

function parseDbNameFromUri(uri: string): string | null {
  try {
    const withoutQuery = uri.split("?")[0] ?? "";
    const match = withoutQuery.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^/]+)$/);
    return match?.[1] ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export async function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("Missing MONGODB_URI environment variable");
  }

  if (
    !globalForMongo.__runwayMongoClientPromise ||
    globalForMongo.__runwayMongoUri !== uri
  ) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    const promise = client.connect().catch((err) => {
      if (globalForMongo.__runwayMongoClientPromise === promise) {
        globalForMongo.__runwayMongoClientPromise = undefined;
        globalForMongo.__runwayMongoUri = undefined;
      }
      throw err;
    });
    globalForMongo.__runwayMongoClientPromise = promise;
    globalForMongo.__runwayMongoUri = uri;
  }

  return globalForMongo.__runwayMongoClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("Missing MONGODB_URI environment variable");
  }
  const dbName =
    process.env.MONGODB_DB?.trim() || parseDbNameFromUri(uri) || "brisk";
  const client = await getMongoClient();
  return client.db(dbName);
}

