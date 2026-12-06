"""Publish named public files to shootergames.wiki using this PC's SSH key."""

import argparse
import os
import shlex
import shutil
import subprocess
from pathlib import Path


REPO = Path(__file__).resolve().parents[1]
DESTINATION = "shootergames-publish@111.229.114.250:."


def find_rsync():
    installed = shutil.which("rsync.exe")
    if installed:
        return Path(installed)
    engines = Path(os.environ["ProgramFiles"]) / "Epic Games"
    bundled = sorted(engines.glob("UE_*/Engine/Extras/ThirdPartyNotUE/cwrsync/bin/rsync.exe"))
    if not bundled:
        raise SystemExit("找不到 rsync.exe。请将 cwRsync 的 bin 目录加入 PATH。")
    return bundled[-1]


def cygwin_path(path):
    return "/cygdrive/" + path.drive[0].lower() + path.as_posix()[2:]


def ssh_command():
    ssh_dir = Path.home() / ".ssh"
    identity = ssh_dir / "id_ed25519_shootergames_publish"
    known_hosts = ssh_dir / "known_hosts_shootergames"
    for path in (identity, known_hosts):
        if not path.is_file():
            raise SystemExit(f"缺少本机发布配置：{path}")
    return shlex.join([
        "ssh", "-F", "/dev/null", "-T", "-o", "BatchMode=yes",
        "-o", "IdentitiesOnly=yes", "-o", "StrictHostKeyChecking=yes",
        "-o", "HostKeyAlgorithms=ssh-ed25519", "-o", "ConnectTimeout=10",
        "-o", "UserKnownHostsFile=" + cygwin_path(known_hosts), "-i", cygwin_path(identity),
    ])


def public_file(root, name):
    path = Path(name)
    if path.anchor or not path.parts or any(
        part.startswith(".") or part.casefold() == "local-only" or ":" in part
        for part in path.parts
    ):
        raise SystemExit(f"请指定公开目录下的相对文件名：{name}")
    source = root / path
    if not source.is_file() or source.resolve() != source:
        raise SystemExit(f"找不到普通发布文件，或路径包含链接：{source}")
    return path.as_posix()


def main():
    parser = argparse.ArgumentParser(description="通过 SSH 只发布指定文件，保留站上其他内容。")
    parser.add_argument("files", nargs="+", help="相对于发布目录的文件名，可指定多个")
    parser.add_argument("--site-dir", type=Path, default=REPO / "_site-self-hosted",
                        help="本次发布文件所在的目录，默认使用项目的 _site-self-hosted")
    parser.add_argument("--dry-run", action="store_true", help="预览待传文件")
    args = parser.parse_args()
    root = args.site_dir.resolve(strict=True)
    names = [public_file(root, name) for name in args.files]
    rsync = find_rsync()
    if not rsync.with_name("ssh.exe").is_file():
        raise SystemExit(f"找不到与 cwRsync 配套的 ssh.exe：{rsync.parent}")
    command = [
        str(rsync), "--checksum", "--itemize-changes", "--no-implied-dirs",
        "--omit-dir-times", "--chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r",
        "--from0", "--files-from=-", "-e", ssh_command(),
    ]
    if args.dry_run:
        command.append("--dry-run")
    command.extend(["./", DESTINATION])
    manifest = ("\0".join(names) + "\0").encode("utf-8")
    env = dict(os.environ, PATH=str(rsync.parent) + os.pathsep + os.environ["PATH"], LC_ALL="C.UTF-8")
    return subprocess.run(command, cwd=root, input=manifest, env=env).returncode


if __name__ == "__main__":
    raise SystemExit(main())
