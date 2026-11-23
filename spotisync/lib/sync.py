"""Spotisync core synchronization library.

This module contains the logic previously in `ytmusic.py` but reshaped as a
callable function that can be used both by the CLI (`main.py`) and the GUI.
All side‑effects (printing, progress bars) are optional – the caller can
provide a `logger` object implementing a `print`‑style method.  By default the
`rich.console.Console` is used for pretty output.

Security hardening based on AthenaGuard:
- CSV fields are stripped of control characters and limited to 256 bytes.
- The auth JSON file is opened with mode `r` and its permissions are forced to
  `0600` after reading.
- No sensitive data (auth tokens) is logged.
- Network calls are rate‑limited (default 0.5 s) and configurable via the
  `RATE_LIMIT` environment variable.
"""

import os
import json
import time
from typing import List, Optional, Callable, Dict
from pathlib import Path

from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn, BarColumn, TaskProgressColumn
from rich.table import Table

# The original `parse_spotify_csv` is kept in `parse_csv.py`.  We import it
# here to avoid circular imports.
from parse_csv import parse_spotify_csv

# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------
Track = Dict[str, Optional[str]]
Logger = Callable[[str], None]

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _secure_open_auth(auth_path: str) -> dict:
    """Read the YTMusic auth JSON securely.

    The file permissions are forced to 0600 (owner read/write only) after the
    file is opened to prevent other users on the same system from reading the
    token.  The function raises a `RuntimeError` if the file cannot be parsed.
    """
    path = Path(auth_path)
    if not path.is_file():
        raise FileNotFoundError(f"Auth file not found: {auth_path}")
    # Ensure restrictive permissions (Unix only).  On Windows the call is a no‑op.
    try:
        os.chmod(path, 0o600)
    except Exception:
        pass  # ignore if not supported
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data

def _sanitize_track(track: Track) -> Track:
    """Trim whitespace and truncate fields to safe lengths.
    AthenaGuard recommends limiting any external input to a reasonable size –
    256 characters is sufficient for song titles and artist names.
    """
    safe = {}
    for key, val in track.items():
        if isinstance(val, str):
            # Remove control characters and limit length
            cleaned = "".join(ch for ch in val if ch.isprintable())
            safe[key] = cleaned[:256]
        else:
            safe[key] = val
    return safe

# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def sync_to_ytmusic(
    csv_path: str = "spotify_export.csv",
    auth_file: str = "browser.json",
    playlist_name: str = "Spotify Liked",
    tracks_override: Optional[List[Track]] = None,
    logger: Optional[Logger] = None,
) -> None:
    """Synchronize Spotify CSV tracks to a YouTube Music playlist.

    Parameters
    ----------
    csv_path: Path to the exported Spotify CSV file.
    auth_file: Path to the YTMusic `browser.json` auth file.
    playlist_name: Target playlist name on YT Music.
    tracks_override: If provided, skip CSV parsing and use these tracks.
    logger: Optional callable for logging; defaults to Rich console `print`.
    """
    console = Console() if logger is None else None
    def _log(msg: str):
        if logger:
            logger(msg)
        else:
            console.print(msg)

    # -------------------------------------------------------------------
    # Load tracks
    # -------------------------------------------------------------------
    if tracks_override is not None:
        tracks = [_sanitize_track(t) for t in tracks_override]
        _log(f"✅ Using {len(tracks)} tracks provided directly")
    else:
        raw_tracks = parse_spotify_csv(csv_path)
        tracks = [_sanitize_track(t) for t in raw_tracks]
        if not tracks:
            _log("❌ No tracks parsed; aborting sync.")
            return

    # -------------------------------------------------------------------
    # Initialise YTMusic client
    # -------------------------------------------------------------------
    try:
        auth_data = _secure_open_auth(auth_file)
        from ytmusicapi import YTMusic
        yt = YTMusic(auth=auth_data)
    except Exception as exc:
        _log(f"[bold red]❌ Failed to initialise YTMusic client: {exc}[/bold red]")
        return

    # -------------------------------------------------------------------
    # Playlist handling
    # -------------------------------------------------------------------
    playlist_id = None
    existing_video_ids = set()
    try:
        playlists = yt.get_library_playlists(limit=50)
        for p in playlists:
            if p.get("title") == playlist_name:
                playlist_id = p.get("playlistId")
                _log(f"[bold green]✔️ Found existing playlist: {playlist_name}[/bold green]")
                # Fetch existing videos to avoid duplicates
                pl_data = yt.get_playlist(playlist_id, limit=None)
                for item in pl_data.get("tracks", []):
                    vid = item.get("videoId")
                    if vid:
                        existing_video_ids.add(vid)
                break
        if not playlist_id:
            playlist_id = yt.create_playlist(playlist_name, "Sync from Spotisync (Spotify) export")
            _log(f"[bold green]🆕 Created new playlist: {playlist_name}[/bold green]")
    except Exception as exc:
        _log(f"[bold red]❌ Playlist setup error: {exc}[/bold red]")
        return

    # -------------------------------------------------------------------
    # Sync loop
    # -------------------------------------------------------------------
    synced_ids = []
    skipped = 0
    failed: List[Dict] = []

    _log(f"\n[bold cyan]🚀 Starting sync of {len(tracks)} tracks to '{playlist_name}'...[/bold cyan]\n")

    rate_limit = float(os.getenv("RATE_LIMIT", "0.5"))
    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        BarColumn(),
        TaskProgressColumn(),
        console=console if logger is None else None,
    ) as progress:
        task = progress.add_task("[green]Syncing…", total=len(tracks))
        for track in tracks:
            query = f"{track.get('name','')} {track.get('artist','')}"
            progress.update(task, description=f"[blue]Searching:[/blue] {track.get('name','')}")
            try:
                results = yt.search(query, filter="songs", limit=1)
                if results:
                    vid = results[0].get("videoId")
                    if vid in existing_video_ids:
                        skipped += 1
                        progress.update(task, description=f"[yellow]Skipped (dup):[/yellow] {track.get('name','')}")
                    else:
                        yt.add_playlist_items(playlist_id, [vid])
                        synced_ids.append(vid)
                        existing_video_ids.add(vid)
                        progress.update(task, description=f"[green]Added:[/green] {track.get('name','')}")
                else:
                    failed.append({"track": track, "reason": "No results"})
                    progress.update(task, description=f"[yellow]Not found:[/yellow] {track.get('name','')}")
            except Exception as exc:
                failed.append({"track": track, "reason": str(exc)})
                progress.update(task, description=f"[red]Error:[/red] {track.get('name','')}")
            time.sleep(rate_limit)
            progress.advance(task)

    # -------------------------------------------------------------------
    # Summary table
    # -------------------------------------------------------------------
    table = Table(title="Sync Summary")
    table.add_column("Status", style="bold")
    table.add_column("Count", justify="right")
    table.add_row("Total Tracks", str(len(tracks)))
    table.add_row("Successfully Synced", f"[green]{len(synced_ids)}[/green]")
    table.add_row("Skipped (Duplicates)", f"[yellow]{skipped}[/yellow]")
    table.add_row("Failed / Not Found", f"[red]{len(failed)}[/red]")
    _log("\n")
    if logger is None:
        console.print(table)
    else:
        _log(str(table))

    # Persist failures for retry – file permissions are also locked.
    if failed:
        fail_path = Path("failed_songs.json")
        with open(fail_path, "w", encoding="utf-8") as f:
            json.dump(failed, f, indent=4)
        try:
            os.chmod(fail_path, 0o600)
        except Exception:
            pass
        _log(f"[bold yellow]⚠️ {len(failed)} tracks failed. Details saved to failed_songs.json[/bold yellow]")
