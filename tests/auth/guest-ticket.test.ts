import { describe, expect, it } from "vitest";
import { issueGuestTicket, readGuestTicket } from "@/lib/auth/guest-ticket";

const SECRET = "secreto-del-servidor-de-prueba";
const GUEST = "10000000-0000-4000-8000-0000000000bb";

describe("comprobante de invitado", () => {
  it("es auténtico solo con el secreto del servidor, sin alterar y vigente", async () => {
    const now = Date.now();
    const ticket = await issueGuestTicket(GUEST, SECRET, now);
    expect(await readGuestTicket(ticket, SECRET, now)).toBe(GUEST);
    expect(await readGuestTicket(ticket, "otro-secreto", now)).toBeNull();
    const [, exp, sig] = ticket.split(".");
    expect(await readGuestTicket(`10000000-0000-4000-8000-0000000000cc.${exp}.${sig}`, SECRET, now)).toBeNull();
    expect(await readGuestTicket(`${GUEST}.${Number(exp) + 60}.${sig}`, SECRET, now)).toBeNull();
    expect(await readGuestTicket(ticket, SECRET, now + 25 * 3600 * 1000)).toBeNull();
  });
  it("rechaza basura, ids que no son uuid y secretos vacíos", async () => {
    for (const junk of [undefined, "", "a.b.c", "x.y.z.w"]) expect(await readGuestTicket(junk, SECRET)).toBeNull();
    await expect(issueGuestTicket("no-es-uuid", SECRET)).rejects.toThrow();
    await expect(issueGuestTicket(GUEST, "")).rejects.toThrow();
    expect(await readGuestTicket(await issueGuestTicket(GUEST, SECRET), "")).toBeNull();
  });
});
