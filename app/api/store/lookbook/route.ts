import { NextResponse } from "next/server";
import { getLiveCatalogFromDb } from "@/lib/lookbook-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await getLiveCatalogFromDb();
    return NextResponse.json(catalog, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/store/lookbook failed:", err);
    return NextResponse.json(
      { error: "Failed to load lookbook data from MongoDB" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

