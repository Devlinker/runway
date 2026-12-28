import { NextRequest, NextResponse } from "next/server";
import { getProductByIdOrSlugFromDb } from "@/lib/lookbook-db";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const data = await getProductByIdOrSlugFromDb(id);
    if (!data) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.json(data, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("GET /api/products/[id] failed:", err);
    return NextResponse.json(
      { error: "Failed to load product from MongoDB" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

