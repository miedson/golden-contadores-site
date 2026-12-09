import { createDefaultContactPostHandler } from "@/src/modules/contacts/contact-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const postContact = createDefaultContactPostHandler();

export async function POST(request: Request) {
  return postContact(request);
}

function methodNotAllowed() {
  return Response.json({ ok: false, code: "METHOD_NOT_ALLOWED" }, {
    status: 405,
    headers: {
      "Allow": "POST",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function GET() { return methodNotAllowed(); }
export async function HEAD() { return new Response(null, { status: 405, headers: { "Allow": "POST", "Cache-Control": "no-store, max-age=0" } }); }
export async function PUT() { return methodNotAllowed(); }
export async function PATCH() { return methodNotAllowed(); }
export async function DELETE() { return methodNotAllowed(); }
export async function OPTIONS() { return methodNotAllowed(); }
