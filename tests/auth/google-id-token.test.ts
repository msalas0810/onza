import { describe, it, expect, beforeAll } from "vitest";
import { GoogleTokenError, verifyGoogleIdToken, type Jwk } from "@/lib/auth/google-id-token";

const CLIENT = "123456789-abc.apps.googleusercontent.com";
const NONCE = "nonce-de-prueba-1";
const NOW = 1_800_000_000_000;
const b64 = (data: Uint8Array | string) =>
  Buffer.from(typeof data === "string" ? data : data).toString("base64url");

let good: CryptoKeyPair;
let other: CryptoKeyPair;
let keys: Jwk[];

const gen = () =>
  crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;

async function sign(claims: Record<string, unknown>, pair = good, header: Record<string, unknown> = { alg: "RS256", kid: "k1", typ: "JWT" }) {
  const body = {
    iss: "https://accounts.google.com", aud: CLIENT, sub: "1100", email: "Persona@Gmail.com", email_verified: true,
    nonce: NONCE, iat: NOW / 1000 - 10, exp: NOW / 1000 + 3000, name: "Persona", picture: "https://lh3.googleusercontent.com/a",
    ...claims,
  };
  const signingInput = `${b64(JSON.stringify(header))}.${b64(JSON.stringify(body))}`;
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(signingInput)));
  return `${signingInput}.${b64(signature)}`;
}
const verify = (token: string, over: Partial<{ nonce: string; clientId: string }> = {}) =>
  verifyGoogleIdToken(token, { clientId: CLIENT, nonce: NONCE, keys, now: NOW, ...over });
const code = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof GoogleTokenError ? e.code : `other:${e}`));

beforeAll(async () => {
  good = await gen();
  other = await gen();
  keys = [{ ...(await crypto.subtle.exportKey("jwk", good.publicKey)), kid: "k1" }];
});

describe("verificación del ID token de Google", () => {
  it("acepta un token válido y normaliza el correo", async () => {
    expect(await verify(await sign({}))).toEqual({ sub: "1100", email: "persona@gmail.com", name: "Persona", picture: "https://lh3.googleusercontent.com/a" });
  });
  it("acepta el emisor sin esquema", async () => {
    expect(await code(verify(await sign({ iss: "accounts.google.com" })))).toBe("ok");
  });
  it("rechaza una firma de otra clave", async () => {
    expect(await code(verify(await sign({}, other)))).toBe("SIGNATURE");
  });
  it("rechaza un token manipulado (cambia el correo después de firmar)", async () => {
    const [h, , s] = (await sign({})).split(".");
    const forged = `${h}.${b64(JSON.stringify({ iss: "https://accounts.google.com", aud: CLIENT, sub: "1", email: "admin.choliempresas@gmail.com", email_verified: true, nonce: NONCE, exp: NOW / 1000 + 100 }))}.${s}`;
    expect(await code(verify(forged))).toBe("SIGNATURE");
  });
  it("rechaza una audiencia ajena (token de otra aplicación)", async () => {
    expect(await code(verify(await sign({ aud: "999-x.apps.googleusercontent.com" })))).toBe("CLAIMS");
  });
  it("rechaza un emisor ajeno", async () => {
    expect(await code(verify(await sign({ iss: "https://evil.example.com" })))).toBe("CLAIMS");
  });
  it("rechaza un token vencido y uno emitido en el futuro", async () => {
    expect(await code(verify(await sign({ exp: NOW / 1000 - 120 })))).toBe("CLAIMS");
    expect(await code(verify(await sign({ iat: NOW / 1000 + 600 })))).toBe("CLAIMS");
  });
  it("exige el nonce propio: otro nonce, sin nonce y sin cookie fallan", async () => {
    expect(await code(verify(await sign({ nonce: "otro" })))).toBe("NONCE");
    expect(await code(verify(await sign({ nonce: undefined })))).toBe("NONCE");
    expect(await code(verify(await sign({}), { nonce: "" }))).toBe("CLAIMS");
  });
  it("exige correo verificado", async () => {
    expect(await code(verify(await sign({ email_verified: false })))).toBe("UNVERIFIED_EMAIL");
    expect(await code(verify(await sign({ email: undefined })))).toBe("UNVERIFIED_EMAIL");
  });
  it("rechaza algoritmos distintos de RS256 (none, HS256) y claves desconocidas", async () => {
    expect(await code(verify(await sign({}, good, { alg: "none", kid: "k1" })))).toBe("MALFORMED");
    expect(await code(verify(await sign({}, good, { alg: "HS256", kid: "k1" })))).toBe("MALFORMED");
    expect(await code(verify(await sign({}, good, { alg: "RS256", kid: "desconocida" })))).toBe("SIGNATURE");
  });
  it("rechaza entradas mal formadas", async () => {
    for (const t of ["", "a.b", "a.b.c.d", "no-es-jwt", "a".repeat(7000)]) expect(await code(verify(t))).toBe("MALFORMED");
  });
});
