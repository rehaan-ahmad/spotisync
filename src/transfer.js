import Papa from "papaparse";

export function parseTracks(csv) {
  const { data, errors } = Papa.parse(csv.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase(),
    delimitersToGuess: [",", ";", "\t"],
  });
  if (errors.some((e) => e.type === "Quotes" || e.code === "TooManyFields"))
    throw Error("Check the CSV formatting or export the playlist again.");
  const tracks = [],
    seen = new Set();
  const clean = (s) =>
    s
      ?.replace(/[\x00-\x1f]/g, " ")
      .trim()
      .slice(0, 256);
  for (const row of data) {
    const name = clean(row["track name"] || row.title || row.track);
    const artist = clean(row["artist name(s)"] || row.artist || row.artists);
    if (!name || !artist) continue;
    const key = JSON.stringify([name, artist]).toLowerCase();
    if (!seen.has(key)) {
      tracks.push({ name, artist });
      seen.add(key);
    }
  }
  if (!tracks.length)
    throw Error(
      "No songs found. Choose a CSV with Track Name and Artist Name(s) columns.",
    );
  return { tracks, omitted: data.length - tracks.length };
}

export function downloadRemaining(tracks, title) {
  const csv = Papa.unparse(
    tracks.map(({ name, artist }) => ({
      "Track Name": name,
      "Artist Name(s)": artist,
    })),
    { escapeFormulae: true },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = title + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function authorize(client_id) {
  return new Promise((resolve, reject) => {
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth)
      throw Error(
        "Google sign-in is unavailable. Check your connection and allow accounts.google.com.",
      );
    const scope = "https://www.googleapis.com/auth/youtube";
    oauth
      .initTokenClient({
        client_id,
        scope,
        callback: (r) =>
          r.access_token && oauth.hasGrantedAllScopes(r, scope)
            ? resolve(r.access_token)
            : reject(Error("Allow YouTube access to transfer this playlist.")),
        error_callback: () =>
          reject(Error("Sign-in did not finish. Allow pop-ups and try again.")),
      })
      .requestAccessToken();
  });
}

export function youtube(token, signal) {
  async function request(path, params, body) {
    const response = await fetch(
      "https://youtube.googleapis.com/youtube/v3/" +
        path +
        "?" +
        new URLSearchParams(params),
      {
        method: body ? "POST" : "GET",
        signal,
        headers: {
          Authorization: "Bearer " + token,
          ...(body && { "Content-Type": "application/json" }),
        },
        body: JSON.stringify(body),
      },
    );
    const data = await response.json();
    if (response.ok) return data;
    const reason = data.error?.errors?.[0]?.reason;
    if (/quota|limit/i.test(reason) || response.status === 429)
      throw Error(
        "YouTube’s request limit was reached. Try again later using the same playlist name.",
      );
    if (response.status === 401)
      throw Error("Google access expired. Sign in again to continue.");
    if (["videoNotFound", "videoAlreadyInPlaylist"].includes(reason))
      return { reason };
    throw Error(
      data.error?.message || "YouTube could not complete the transfer.",
    );
  }
  async function list(path, params) {
    let pageToken = "",
      items = [];
    do {
      const page = await request(path, {
        part: "snippet",
        maxResults: 50,
        ...params,
        pageToken,
      });
      items.push(...page.items);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }
  return async function transfer(title, tracks, update, onPlaylist) {
    const playlists = await list("playlists", {
      mine: true,
      part: "snippet,status",
    });
    let playlist = playlists.find((p) => p.snippet.title === title);
    const ids = new Set();
    if (playlist) {
      if (
        playlist.status?.privacyStatus !== "private" &&
        !window.confirm(
          "This playlist is visible to others. Add songs to “" + title + "”?",
        )
      )
        throw Error("Choose a different name to create a private playlist.");
      onPlaylist(playlist.id);
      for (const item of await list("playlistItems", {
        playlistId: playlist.id,
      }))
        ids.add(item.snippet.resourceId.videoId);
    }
    for (const track of tracks) {
      if (signal.aborted) return;
      const q = (track.name + " " + track.artist).replace(/[|]/g, " ");
      const result = await request("search", {
        part: "snippet",
        type: "video",
        videoCategoryId: "10",
        q,
        maxResults: 1,
      });
      const videoId = result.items[0]?.id.videoId;
      if (!videoId) {
        update(track, "Unmatched");
        continue;
      }
      if (ids.has(videoId)) {
        update(track, "Skipped");
        continue;
      }
      if (!playlist) {
        playlist = await request(
          "playlists",
          { part: "snippet,status" },
          { snippet: { title }, status: { privacyStatus: "private" } },
        );
        onPlaylist(playlist.id);
      }
      const inserted = await request(
        "playlistItems",
        { part: "snippet" },
        {
          snippet: {
            playlistId: playlist.id,
            resourceId: { kind: "youtube#video", videoId },
          },
        },
      );
      if (inserted.reason === "videoNotFound") {
        update(track, "Unmatched");
        continue;
      }
      ids.add(videoId);
      update(track, inserted.reason ? "Skipped" : "Added");
    }
  };
}
