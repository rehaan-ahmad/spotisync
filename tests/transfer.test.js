import test from "node:test";
import assert from "node:assert/strict";
import { parseTracks, youtube } from "../src/transfer.js";

test("reads quoted fields, BOM and removes incomplete and repeated rows", () => {
  assert.deepEqual(
    parseTracks(
      '\ufeffTrack Name,Artist Name(s)\r\n"A, B",C\r\n"A, B",c\r\n,D',
    ),
    { tracks: [{ name: "A, B", artist: "C" }], omitted: 2 },
  );
  assert.throws(() => parseTracks("Unknown,Wrong\nA,B"), /No songs/);
});
test("paginates playlists and videos, skips duplicates and flags misses", async (t) => {
  const responses = [
    { items: [], nextPageToken: "p" },
    {
      items: [
        {
          id: "id",
          snippet: { title: "T" },
          status: { privacyStatus: "private" },
        },
      ],
    },
    { items: [], nextPageToken: "v" },
    { items: [{ snippet: { resourceId: { videoId: "existing" } } }] },
    { items: [{ id: { videoId: "existing" } }] },
    { items: [] },
  ];
  const paths = [],
    results = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.method, "GET");
    paths.push(new URL(url).searchParams.get("pageToken"));
    return Response.json(responses.shift());
  });
  await youtube("token", new AbortController().signal)(
    "T",
    [
      { name: "A", artist: "B" },
      { name: "C", artist: "D" },
    ],
    (_, s) => results.push(s),
    (id) => assert.equal(id, "id"),
  );
  assert.deepEqual(paths, ["", "p", "", "v", null, null]);
  assert.deepEqual(results, ["Skipped", "Unmatched"]);
});
test("halts immediately on quota errors", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      { error: { errors: [{ reason: "quotaExceeded" }] } },
      { status: 403 },
    ),
  );
  await assert.rejects(
    youtube("token", new AbortController().signal)("T", [{}, {}]),
    /limit/,
  );
  assert.equal(request.mock.callCount(), 1);
});
