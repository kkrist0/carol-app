export class MailError extends Error {
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "MailError";
    this.code = code;
    this.status = status;
  }

  code: string;
  status: number;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
  Vary: "Origin",
};

export function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function respondOptions() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export function getCorsHeaders() {
  return corsHeaders;
}

export async function parseJson(request: Request) {
  try {
    return await request.json();
  } catch {
    throw new MailError("INVALID_JSON", "Il corpo della richiesta non è un JSON valido.");
  }
}

export function errorResponse(error: unknown) {
  if (error instanceof MailError) {
    return respond({ ok: false, code: error.code, message: error.message }, error.status);
  }
  console.error("Email function failed", error instanceof Error ? error.name : "UnknownError");
  return respond(
    { ok: false, code: "MAIL_SERVICE_UNAVAILABLE", message: "Servizio email temporaneamente non disponibile." },
    500
  );
}
