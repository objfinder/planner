"""Auto-publish generated GCN alert reports & index.html to a GitHub Pages repository."""

from __future__ import annotations

import logging
import shutil
import subprocess
from pathlib import Path

from .config import AppConfig

logger = logging.getLogger(__name__)


def publish_reports_to_github_pages(
    cfg: AppConfig,
    reports_dir: Path | None = None,
    *,
    timeout_sec: int = 25,
) -> bool:
    """Sync index.html and latest max_reports HTML/PNG files to the Pages repo and push.

    Never raises on network/git errors so Telegram delivery is never blocked.
    """
    gh_cfg = cfg.publisher.get("github_pages") if isinstance(cfg.publisher, dict) else None
    if not isinstance(gh_cfg, dict) or not gh_cfg.get("enabled"):
        return False

    repo_dir_raw = str(gh_cfg.get("repo_dir") or "").strip()
    if not repo_dir_raw:
        logger.warning("publisher.github_pages.enabled is true but repo_dir is empty; skipping publish.")
        return False

    repo_dir = Path(repo_dir_raw).expanduser()
    if not (repo_dir / ".git").is_dir():
        logger.warning("GitHub Pages publish repo not initialized at %s; skipping publish.", repo_dir)
        return False

    src_dir = reports_dir or cfg.reports_dir
    if not src_dir.is_dir():
        return False

    branch = str(gh_cfg.get("branch") or "main").strip() or "main"
    max_reports = max(1, int(gh_cfg.get("max_reports", 100)))

    try:
        # Collect latest max_reports HTML files (excluding index.html)
        html_files = sorted(
            (p for p in src_dir.glob("*.html") if p.name != "index.html"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )[:max_reports]

        keep_names: set[str] = set()
        index_src = src_dir / "index.html"
        if index_src.is_file():
            shutil.copy2(index_src, repo_dir / "index.html")
            keep_names.add("index.html")

        for hf in html_files:
            shutil.copy2(hf, repo_dir / hf.name)
            keep_names.add(hf.name)
            png_src = src_dir / f"{hf.stem}.png"
            if png_src.is_file():
                shutil.copy2(png_src, repo_dir / png_src.name)
                keep_names.add(png_src.name)

        # Remove stale generated .html/.png files beyond max_reports (never touch .git/.github/.nojekyll)
        for existing in list(repo_dir.glob("*.html")) + list(repo_dir.glob("*.png")):
            if existing.name not in keep_names:
                existing.unlink(missing_ok=True)

        subprocess.run(
            ["git", "add", "-A"],
            cwd=str(repo_dir),
            check=True,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
        )
        diff = subprocess.run(
            ["git", "diff", "--cached", "--quiet"],
            cwd=str(repo_dir),
            capture_output=True,
            timeout=timeout_sec,
        )
        if diff.returncode == 0:
            logger.debug("GitHub Pages publish repo already up to date.")
            return True

        subprocess.run(
            ["git", "commit", "-m", "Update GCN alerts dashboard"],
            cwd=str(repo_dir),
            check=True,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
        )
        subprocess.run(
            ["git", "push", "origin", branch],
            cwd=str(repo_dir),
            check=True,
            capture_output=True,
            text=True,
            timeout=timeout_sec,
        )
        logger.info("Published %d alert report(s) + index.html to GitHub Pages (%s).", len(html_files), repo_dir)
        return True
    except Exception as exc:
        logger.warning("GitHub Pages publish failed (continuing without blocking Telegram): %s", exc)
        return False
