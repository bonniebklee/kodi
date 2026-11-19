import { editImage, responseText, OpenAIError } from "./openai.server";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("openai.server", () => {
  beforeEach(() => { process.env["OPENAI_API_KEY"] = "sk-test"; });
  afterEach(() => { delete process.env["OPENAI_API_KEY"]; });

  it("joins output_text parts from /responses and sends the bearer key", async () => {
    const transport = vi.fn(async () => json({ output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: '{"a":' }, { type: "output_text", text: "1}" }] }] }));
    expect(await responseText({ model: "m" }, transport as unknown as typeof fetch)).toBe('{"a":1}');
    const [url, init] = transport.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.openai.com/v1/responses");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer sk-test");
  });

  it("posts every reference image as image[] plus the other fields", async () => {
    const transport = vi.fn(async () => json({ data: [{ b64_json: "AAA" }] }));
    const images = [new Blob(["g"], { type: "image/jpeg" }), new Blob(["a"], { type: "image/png" })];
    const result = await editImage(images, { model: "img", n: 1, size: "768x1024" }, transport as unknown as typeof fetch);
    expect(result.data?.[0]?.b64_json).toBe("AAA");
    const form = (transport.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
    expect(form.getAll("image[]").map((f) => (f as File).name)).toEqual(["image-0.jpeg", "image-1.png"]);
    expect([form.get("model"), form.get("n"), form.get("size")]).toEqual(["img", "1", "768x1024"]);
  });

  it("throws OpenAIError with the API status and message", async () => {
    const transport = vi.fn(async () => json({ error: { message: "Rate limit" } }, 429));
    await expect(responseText({}, transport as unknown as typeof fetch)).rejects.toMatchObject({ status: 429, message: "Rate limit" });
  });

  it("fails fast without a key", async () => {
    delete process.env["OPENAI_API_KEY"];
    const transport = vi.fn();
    await expect(responseText({}, transport as unknown as typeof fetch)).rejects.toBeInstanceOf(OpenAIError);
    expect(transport).not.toHaveBeenCalled();
  });
});
