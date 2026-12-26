import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  CircleHelp,
  Moon,
  Sun,
  Upload,
  ShieldCheck,
  X,
  Music2,
  ArrowLeft,
  FileMusic,
  ArrowRight,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import { Route, Folder } from "./Artwork";
import { authorize, parseTracks, youtube, downloadRemaining } from "./transfer";

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const sample = `Track Name,Artist Name(s)
Midnight City,M83
Space Song,Beach House
Pink + White,Frank Ocean
Sunset Lover,Petit Biscuit
Dreams,Fleetwood Mac`;
function ExportLink() {
  return (
    <a href="https://exportify.app/" target="_blank" rel="noreferrer">
      Exportify <ArrowUpRight size={16} />
    </a>
  );
}

function App() {
  const [dark, setDark] = useState(localStorage.theme === "dark");
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [list, setList] = useState(null);
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState("");
  const [playlist, setPlaylist] = useState("");
  const [statuses, setStatuses] = useState(new Map());
  const file = useRef(),
    help = useRef(),
    controller = useRef();
  const busy = phase === "Connecting" || phase === "Transferring";
  const done = phase === "Finished";
  const tracks = list?.tracks || [];
  const pending = tracks.filter(
    (t) => !statuses.has(t) || statuses.get(t) === "Unmatched",
  );
  const count = (s) => [...statuses.values()].filter((v) => v === s).length;
  function load(csv, name, demo = false) {
    setList({ ...parseTracks(csv), demo });
    setTitle(name.slice(0, 100));
    setError("");
    if (clientId && !demo && !document.getElementById("google")) {
      const script = document.createElement("script");
      script.id = "google";
      script.src = "https://accounts.google.com/gsi/client";
      setLoadingGoogle(true);
      script.onload = () => setLoadingGoogle(false);
      script.onerror = () => {
        setLoadingGoogle(false);
        script.remove();
        setError(
          "Google sign-in could not load. Check your connection and choose the file again.",
        );
      };
      document.head.append(script);
    }
  }
  async function read(f) {
    if (!f) return;
    try {
      if (!/\.csv$/i.test(f.name) || f.size > 20 * 1024 * 1024)
        throw Error("Choose a CSV file up to 20 MB.");
      load(
        await f.text(),
        f.name.replace(/\.csv$/i, "").replace(/_/g, " ") || "Spotify Liked",
      );
    } catch (e) {
      setError(e.message);
    }
  }
  function reset() {
    setList(null);
    setStatuses(new Map());
    setPhase("");
    setPlaylist("");
    setError("");
  }
  async function start() {
    setError("");
    setPhase("Connecting");
    const control = new AbortController();
    controller.current = control;
    try {
      const token = await authorize(clientId);
      setPhase("Transferring");
      setStatuses(
        (old) => new Map([...old].filter(([, s]) => s !== "Unmatched")),
      );
      await youtube(token, control.signal)(
        title.trim(),
        pending,
        (t, s) => setStatuses((old) => new Map(old).set(t, s)),
        setPlaylist,
      );
      setPhase(control.signal.aborted ? "Paused" : "Finished");
    } catch (e) {
      setPhase("Paused");
      if (!control.signal.aborted) setError(e.message);
    }
  }
  return (
    <div className={dark ? "app dark" : "app"}>
      <header>
        <div className="brand">
          <img src="/icon.svg" alt="" />
          SpotiSync
        </div>
        <nav>
          <button onClick={() => help.current.showModal()}>
            <CircleHelp size={18} />
            How it works
          </button>
          <button
            aria-label="Toggle theme"
            onClick={() => {
              localStorage.theme = dark ? "light" : "dark";
              setDark(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </nav>
      </header>
      <main>
        <h1>
          {!list
            ? "Transfer your music"
            : done
              ? "Transfer summary"
              : busy
                ? phase + "…"
                : phase === "Paused"
                  ? "Transfer paused"
                  : "Review your playlist"}
        </h1>
        <p className="subtitle">
          {!list
            ? "Move your Spotify playlists to YouTube Music in a few clicks."
            : list.demo
              ? "Sample preview · No changes will be made."
              : busy
                ? "Keep this tab open until the transfer finishes."
                : done
                  ? "Review the results below."
                  : "Check your tracks and choose a playlist name."}
        </p>
        <section>
          {!list ? (
            <>
              <Route />
              <div className="inside">
                <div
                  className={"drop " + (drag ? "active" : "")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    read(e.dataTransfer.files[0]);
                  }}
                  onClick={() => file.current.click()}
                >
                  <Folder />
                  <h2>
                    {drag ? "Drop to import" : "Drop your Spotify CSV here"}
                  </h2>
                  <p>or select a file from your device</p>
                  <button className="primary">
                    <Upload size={18} />
                    Choose file
                  </button>
                </div>
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => {
                    read(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
                <div className="options">
                  <span>
                    Need a CSV? <ExportLink />
                  </span>
                  <button onClick={() => load(sample, "Evening mix", true)}>
                    <FileMusic size={17} />
                    Try a sample
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="review">
              <label>
                Playlist name
                <input
                  value={title}
                  maxLength={100}
                  disabled={busy || !!playlist || list.demo}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              {!list.demo && !playlist && (
                <p>
                  Creates a private YouTube playlist or adds to the first one
                  with this name, keeping its visibility. Matches use the top
                  music video result.
                </p>
              )}
              <div className="counts" aria-live="polite">
                {tracks.length} tracks{" "}
                {list.omitted > 0 &&
                  " · " +
                    list.omitted +
                    " duplicate or incomplete rows ignored"}
              </div>
              {(phase || statuses.size > 0) && (
                <>
                  <progress value={statuses.size} max={tracks.length} />
                  <p role="status">
                    {count("Added")} added · {count("Skipped")} already present
                    · {count("Unmatched")} unmatched
                  </p>
                </>
              )}
              <ol tabIndex="0">
                {tracks.map((t, i) => (
                  <li key={i}>
                    <Music2 size={18} />
                    <div>
                      {t.name}
                      <small>{t.artist}</small>
                    </div>
                    <small>{statuses.get(t)}</small>
                  </li>
                ))}
              </ol>
              {!clientId && !list.demo && (
                <p role="alert">
                  Preview only. The site owner needs to configure
                  VITE_GOOGLE_CLIENT_ID to enable transfers.
                </p>
              )}
              {playlist && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={
                    "https://music.youtube.com/playlist?list=" +
                    encodeURIComponent(playlist)
                  }
                >
                  Open in YouTube Music <ArrowUpRight size={18} />
                </a>
              )}
              {!busy && pending.length > 0 && statuses.size > 0 && (
                <button
                  className="remaining"
                  onClick={() => downloadRemaining(pending, title.trim())}
                >
                  Save remaining tracks as CSV ({pending.length})
                </button>
              )}
              <div className="actions">
                {!busy && (
                  <button onClick={reset}>
                    <ArrowLeft size={17} />
                    {list.demo
                      ? "Choose your CSV"
                      : phase
                        ? "Start over"
                        : "Change file"}
                  </button>
                )}
                {phase === "Transferring" && (
                  <button onClick={() => controller.current.abort()}>
                    Pause transfer
                  </button>
                )}
                {!list.demo &&
                  !busy &&
                  clientId &&
                  (!done || count("Unmatched") > 0) && (
                    <button
                      className="primary"
                      disabled={!title.trim() || loadingGoogle}
                      onClick={start}
                    >
                      {loadingGoogle
                        ? "Loading Google…"
                        : done
                          ? "Retry unmatched"
                          : phase
                            ? "Sign in to resume"
                            : "Sign in with Google & transfer"}
                      <ArrowRight size={17} />
                    </button>
                  )}
              </div>
            </div>
          )}
          {error && <div role="alert">{error}</div>}
        </section>
        <footer>
          <ShieldCheck size={17} />
          Your CSV stays on your device
        </footer>
      </main>
      <dialog ref={help}>
        <button aria-label="Close" onClick={() => help.current.close()}>
          <X />
        </button>
        <h2>How it works</h2>
        <h3>1. Export your playlist</h3>
        <p>
          Open <ExportLink />, sign in to Spotify and select Export beside your
          playlist or Liked Songs.
        </p>
        <h3>2. Choose the CSV</h3>
        <p>
          Drop the file here, check the songs and give the playlist a unique
          name to create a new private playlist.
        </p>
        <h3>3. Transfer with Google</h3>
        <p>
          Sign in and allow YouTube access. Song titles and artists go directly
          to YouTube for matching. Results may differ from Spotify. Only music
          recognized by YouTube Music may appear there.
        </p>
        <p>
          Daily limits apply. Save the remaining tracks as a CSV before closing
          this tab. Import that file later with the same account and playlist
          name.
        </p>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
