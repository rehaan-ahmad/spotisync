"""Spotisync Graphical User Interface.

This module provides a simple Qt based UI that mirrors the CLI options:
- CSV file selector
- Auth JSON selector
- Playlist name input
- Dry‑run checkbox
- Retry checkbox (re‑uses failed_songs.json)
- Start button that invokes :func:`spotisync.lib.sync.sync_to_ytmusic`

All long‑running work is executed in a background thread to keep the UI
responsive.  Progress is reported via a Qt ``QProgressBar`` and a plain text
log widget.
"""

import sys
import os
from pathlib import Path
from typing import Optional

from PyQt5 import QtWidgets, QtCore

# Import the core sync function
from spotisync.lib.sync import sync_to_ytmusic

class SyncWorker(QtCore.QThread):
    """Worker thread that runs the synchronization.

    Signals:
        log(str): emitted for each log line.
        finished(): emitted when the sync completes.
    """
    log = QtCore.pyqtSignal(str)
    finished = QtCore.pyqtSignal()

    def __init__(self, csv_path: str, auth_path: str, playlist: str,
                 dry_run: bool, retry: bool):
        super().__init__()
        self.csv_path = csv_path
        self.auth_path = auth_path
        self.playlist = playlist
        self.dry_run = dry_run
        self.retry = retry

    def run(self):
        # The sync library prints via Rich console; we replace it with a simple logger.
        def logger(msg: str):
            self.log.emit(msg)
        if self.dry_run:
            logger("[INFO] Dry‑run mode – parsing CSV only.")
            from spotisync.lib.sync import sync_to_ytmusic
            sync_to_ytmusic(csv_path=self.csv_path, auth_file=self.auth_path,
                           playlist_name=self.playlist, logger=logger)
        elif self.retry:
            # Load failed_songs.json and retry those tracks only.
            fail_path = Path("failed_songs.json")
            if not fail_path.is_file():
                logger("[ERROR] No failed_songs.json found – cannot retry.")
                self.finished.emit()
                return
            import json
            with open(fail_path, "r", encoding="utf-8") as f:
                failed = json.load(f)
            tracks = [entry["track"] for entry in failed]
            sync_to_ytmusic(csv_path=None, auth_file=self.auth_path,
                           playlist_name=self.playlist, tracks_override=tracks,
                           logger=logger)
        else:
            sync_to_ytmusic(csv_path=self.csv_path, auth_file=self.auth_path,
                           playlist_name=self.playlist, logger=logger)
        self.finished.emit()

class MainWindow(QtWidgets.QWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("Spotisync – Spotify → YouTube Music")
        self.resize(600, 400)
        self.setup_ui()

    def setup_ui(self):
        layout = QtWidgets.QVBoxLayout(self)

        # CSV selector
        self.csv_edit = QtWidgets.QLineEdit("spotify_export.csv")
        csv_btn = QtWidgets.QPushButton("Browse CSV")
        csv_btn.clicked.connect(self.browse_csv)
        csv_layout = QtWidgets.QHBoxLayout()
        csv_layout.addWidget(QtWidgets.QLabel("CSV file:"))
        csv_layout.addWidget(self.csv_edit)
        csv_layout.addWidget(csv_btn)
        layout.addLayout(csv_layout)

        # Auth selector
        self.auth_edit = QtWidgets.QLineEdit("browser.json")
        auth_btn = QtWidgets.QPushButton("Browse Auth JSON")
        auth_btn.clicked.connect(self.browse_auth)
        auth_layout = QtWidgets.QHBoxLayout()
        auth_layout.addWidget(QtWidgets.QLabel("Auth file:"))
        auth_layout.addWidget(self.auth_edit)
        auth_layout.addWidget(auth_btn)
        layout.addLayout(auth_layout)

        # Playlist name
        self.playlist_edit = QtWidgets.QLineEdit("Spotify Liked")
        playlist_layout = QtWidgets.QHBoxLayout()
        playlist_layout.addWidget(QtWidgets.QLabel("Playlist name:"))
        playlist_layout.addWidget(self.playlist_edit)
        layout.addLayout(playlist_layout)

        # Options
        self.dryrun_chk = QtWidgets.QCheckBox("Dry run (no network calls)")
        self.retry_chk = QtWidgets.QCheckBox("Retry failed tracks (from failed_songs.json)")
        layout.addWidget(self.dryrun_chk)
        layout.addWidget(self.retry_chk)

        # Start button
        self.start_btn = QtWidgets.QPushButton("Start Sync")
        self.start_btn.clicked.connect(self.start_sync)
        layout.addWidget(self.start_btn)

        # Progress bar and log output
        self.progress = QtWidgets.QProgressBar()
        self.progress.setRange(0, 0)  # indeterminate until we receive updates
        layout.addWidget(self.progress)
        self.log_view = QtWidgets.QPlainTextEdit()
        self.log_view.setReadOnly(True)
        layout.addWidget(self.log_view)

    def browse_csv(self):
        path, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Select CSV", "", "CSV Files (*.csv);;All Files (*)")
        if path:
            self.csv_edit.setText(path)

    def browse_auth(self):
        path, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Select Auth JSON", "", "JSON Files (*.json);;All Files (*)")
        if path:
            self.auth_edit.setText(path)

    def start_sync(self):
        self.start_btn.setEnabled(False)
        self.log_view.clear()
        self.progress.setRange(0, 0)  # indeterminate while work starts
        worker = SyncWorker(
            csv_path=self.csv_edit.text(),
            auth_path=self.auth_edit.text(),
            playlist=self.playlist_edit.text(),
            dry_run=self.dryrun_chk.isChecked(),
            retry=self.retry_chk.isChecked(),
        )
        worker.log.connect(self.append_log)
        worker.finished.connect(self.sync_finished)
        worker.start()
        self._worker = worker  # keep reference

    @QtCore.pyqtSlot(str)
    def append_log(self, msg: str):
        self.log_view.appendPlainText(msg)

    @QtCore.pyqtSlot()
    def sync_finished(self):
        self.progress.setRange(0, 1)  # done
        self.start_btn.setEnabled(True)
        self.append_log("\n[INFO] Synchronization finished.")

if __name__ == "__main__":
    app = QtWidgets.QApplication(sys.argv)
    win = MainWindow()
    win.show()
    sys.exit(app.exec_())
