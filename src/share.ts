// Share links: a program (and its input) packed into the part of the URL
// after "#", so opening the link loads it with nothing to copy and paste.
// The text is compressed, then base64url-encoded, which keeps links short:
// hello.hiteam is 1,279 bytes but only 195 characters in a link. Browsers
// never send the "#" part to the server.
//
//   #code=<compressed program>&input=<compressed input>&speed=5&run

export type Shared = {
  program: string;
  input: string;
  // A value from the page's speed list; left out for "Fastest".
  speed?: string | undefined;
  // Run the program as soon as the link opens.
  run: boolean;
};

async function compress(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decompress(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

// base64url: base64 with - and _ instead of + and /, and no = padding, so
// it needs no escaping in a URL.
function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

// The part of a share link after "#".
export async function encodeShare(shared: Shared): Promise<string> {
  const params = new URLSearchParams();
  params.set("code", toBase64Url(await compress(shared.program)));
  if (shared.input) params.set("input", toBase64Url(await compress(shared.input)));
  if (shared.speed) params.set("speed", shared.speed);
  // `run` has no value; URLSearchParams would write "run=".
  return params.toString() + (shared.run ? "&run" : "");
}

// Reads a share link's "#" part (with or without the "#"). Returns undefined
// if it isn't a share link, and throws if it is one but is damaged.
export async function decodeShare(hash: string): Promise<Shared | undefined> {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const code = params.get("code");
  if (code === null) return undefined;
  const input = params.get("input");
  return {
    program: await decompress(fromBase64Url(code)),
    input: input === null ? "" : await decompress(fromBase64Url(input)),
    speed: params.get("speed") ?? undefined,
    run: params.has("run"),
  };
}
