import { describe, it, expect } from "vitest";
import { ids } from "./helpers";
import { owner, rpc, setup, users } from "./economy-helpers";

/** Costa Rica (Juego): solo aparece quien activó «Aparecer en el ranking de cada bar». */
describe("social: ranking nacional", () => {
  it("solo entran quienes activaron show_in_rankings; los demás no aparecen ni aunque tengan XP", async () => {
    const db = await setup();
    try {
      await owner(db, "select private.xp_grant($1,120,'s','test',null,'nat-1')", [ids.customer]);
      await owner(db, "select private.xp_grant($1,300,'s','test',null,'nat-2')", [users.friend]);
      await owner(db, "select private.xp_grant($1,900,'s','test',null,'nat-3')", [users.stranger]);
      await rpc(db, ids.customer, "avatar_privacy_save", { presence: "friends", show_in_rankings: true });
      await rpc(db, users.friend, "avatar_privacy_save", { presence: "friends", show_in_rankings: false });
      const board = await rpc<{ rank: number; me: boolean; avatar: { user_id: string } }[]>(
        db,
        ids.customer,
        "social_leaderboard_national",
        "xp",
      );
      expect(board.map((r) => r.avatar.user_id)).toEqual([ids.customer]);
      expect(board[0].me).toBe(true);
      expect(board[0].rank).toBe(1);
    } finally {
      await db.close();
    }
  });

  it("rechaza métricas fuera de la lista", async () => {
    const db = await setup();
    try {
      await expect(rpc(db, ids.customer, "social_leaderboard_national", "dinero")).rejects.toThrow(/INVALID_INPUT/);
    } finally {
      await db.close();
    }
  });
});
