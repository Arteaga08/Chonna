import { afterEach, describe, expect, it } from "vitest";
import { Session } from "../../src/models/session.model.js";
import { User } from "../../src/models/user.model.js";
import { syncIndexes } from "../../src/scripts/sync-indexes.js";

async function names(model: typeof Session | typeof User): Promise<string[]> {
  return (await model.collection.indexes()).map((index) => String(index.name));
}

describe("syncIndexes", () => {
  afterEach(async () => {
    await Session.createIndexes();
    await Session.collection.dropIndexes();
    await Session.createIndexes();
  });

  it("creates the declared unique and TTL indexes from a cold start", async () => {
    await Session.createIndexes();
    await Session.collection.dropIndexes();
    expect(await names(Session)).toEqual(["_id_"]);

    const result = await syncIndexes({ prune: false });

    expect(result.hadFailure).toBe(false);
    expect(await names(Session)).toEqual(expect.arrayContaining(["tokenHash_1", "expiresAt_1"]));
    expect(await names(User)).toContain("email_1");
  });

  it("is idempotent", async () => {
    await syncIndexes({ prune: false });
    const first = await names(Session);
    expect((await syncIndexes({ prune: false })).hadFailure).toBe(false);
    expect(await names(Session)).toEqual(first);
    const diff = await Session.diffIndexes();
    expect(diff.toCreate).toEqual([]);
    expect(diff.toDrop).toEqual([]);
  });

  it("reports a stray index but only drops it with prune", async () => {
    await Session.collection.createIndex({ bogusField: 1 }, { name: "bogus_extra_index" });

    await syncIndexes({ prune: false });
    expect(await names(Session)).toContain("bogus_extra_index");

    const result = await syncIndexes({ prune: true });
    expect(result.hadFailure).toBe(false);
    expect(await names(Session)).not.toContain("bogus_extra_index");
    expect(await names(Session)).toContain("tokenHash_1");
  });
});
