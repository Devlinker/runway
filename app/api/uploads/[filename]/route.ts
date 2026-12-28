import { NextResponse, type NextRequest } from "next/server";

const SAFE_FILENAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  if (!SAFE_FILENAME_RE.test(filename)) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  const backendUrl = (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const fallbackType = MIME_BY_EXT[ext] ?? "application/octet-stream";

  try {
    const upstream = await fetch(`${backendUrl}/api/uploads/${filename}`, {
      cache: "no-store",
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: "Image not found." },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const bytes = await upstream.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? fallbackType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[GET /api/uploads/[filename]]", error);
    return NextResponse.json(
      { error: "Unable to fetch uploaded image from backend." },
      { status: 502 }
    );
  }
}

