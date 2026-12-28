import { NextRequest, NextResponse } from "next/server";
import { getProductsFromDb } from "@/lib/lookbook-db";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const category = request.nextUrl.searchParams.get("category") ?? undefined;
    const search = request.nextUrl.searchParams.get("search") ?? undefined;
    const data = await getProductsFromDb({ category, search });
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/products failed:", err);
    return NextResponse.json(
      { error: "Failed to load products from MongoDB" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

