// Server-only OpenAI REST calls (no SDK). Needs OPENAI_API_KEY in the server environment.
const API = "https://api.openai.com/v1";

export class OpenAIError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function call(path: string, init: RequestInit, transport: typeof fetch) {
  const key = process.env["OPENAI_API_KEY"];
  if (!key) throw new OpenAIError(401, "OPENAI_API_KEY is not set");
  const res = await transport(API + path, { ...init, headers: { Authorization: `Bearer ${key}`, ...init.headers } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new OpenAIError(res.status, body?.error?.message ?? `OpenAI ${res.status}`);
  return body;
}

type ResponseOutput = { output: { type: string; content?: { type: string; text?: string }[] }[] };

/** POST /v1/responses; returns the concatenated output text. */
export async function responseText(body: object, transport: typeof fetch = fetch): Promise<string> {
  const result = (await call("/responses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, transport)) as ResponseOutput;
  return result.output.flatMap((item) => item.type === "message" ? (item.content ?? []).flatMap((part) => part.type === "output_text" && part.text ? [part.text] : []) : []).join("");
}

/** POST /v1/images/edits with one or more reference images (multipart). */
export async function editImage({ images, ...fields }: { images: Blob[] } & Record<string, string | number>, transport: typeof fetch = fetch): Promise<{ data?: { b64_json?: string; url?: string }[] }> {
  const form = new FormData();
  images.forEach((image, i) => form.append("image[]", image, `image-${i}.${image.type.split("/")[1] || "png"}`));
  for (const [name, value] of Object.entries(fields)) form.append(name, String(value));
  return call("/images/edits", { method: "POST", body: form }, transport);
}
