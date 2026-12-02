"""Echte FTP-Requests ausschließlich gegen einen isolierten Loopback-Server prüfen."""
from pathlib import Path
import posixpath
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
from urllib.parse import unquote

AREA_ROOT = Path(__file__).resolve().parents[2]
BUILD_ROOT = AREA_ROOT.parents[1] / "build" / "mychannel-deploy"
sys.path.insert(0, str(AREA_ROOT / "project/tools"))
from remove_path import remove_path


class FtpFixture(socketserver.StreamRequestHandler):
    def reply(self, text):
        self.wfile.write((text + "\r\n").encode()); self.wfile.flush()

    def handle(self):
        self.connection.settimeout(20)
        self.cwd = "/"
        self.data_socket = None
        self.authenticated = False
        self.reply("220 Synthetic fixture")
        try:
            for raw in self.rfile:
                command, _, argument = raw.decode().strip().partition(" ")
                command = command.upper()
                if command == "USER":
                    self.user_ok = argument == "fixture"; self.reply("331 Password required")
                elif command == "PASS":
                    self.authenticated = getattr(self, "user_ok", False) and argument == "only-fixture"
                    self.reply("230 Logged in" if self.authenticated else "530 Invalid synthetic account")
                elif not self.authenticated: self.reply("530 Login required")
                elif command == "QUIT": self.reply("221 Goodbye"); break
                elif command == "SYST": self.reply("215 UNIX Type: L8")
                elif command == "PWD": self.reply('257 "' + self.cwd + '"')
                elif command in {"TYPE", "OPTS"}: self.reply("200 Accepted")
                elif command == "CWD":
                    self.path(argument)
                    self.cwd = posixpath.normpath(posixpath.join(self.cwd, argument)); self.reply("250 Directory changed")
                elif command == "PASV":
                    if self.data_socket: self.data_socket.close()
                    self.data_socket = socket.socket(); self.data_socket.bind(("127.0.0.1", 0)); self.data_socket.listen(1); self.data_socket.settimeout(15)
                    port = self.data_socket.getsockname()[1]
                    self.reply(f"227 Entering Passive Mode (127,0,0,1,{port // 256},{port % 256})")
                elif command == "SIZE": self.reply("213 " + str(self.path(argument).stat().st_size))
                elif command in {"LIST", "RETR", "STOR"}:
                    path = self.path(argument)
                    if command == "LIST":
                        listing = []
                        for p in sorted(path.iterdir()):
                            kind = "drwxr-xr-x" if p.is_dir() else "-rw-r--r--"
                            listing.append(f"{kind} 1 ftp ftp {p.stat().st_size} Jan 01 12:00 {p.name}\r\n")
                        payload = "".join(listing).encode()
                    elif command == "RETR": payload = path.read_bytes()
                    self.reply("150 Data connection")
                    data, _ = self.data_socket.accept()
                    with data:
                        if command == "STOR":
                            with path.open("wb") as output:
                                while chunk := data.recv(65536): output.write(chunk)
                        else: data.sendall(payload)
                    self.data_socket.close(); self.data_socket = None
                    self.reply("226 Transfer complete")
                elif command == "MKD": self.path(argument).mkdir(); self.reply("257 Created")
                elif command == "DELE": self.path(argument).unlink(); self.reply("250 Deleted")
                elif command == "RMD": self.path(argument).rmdir(); self.reply("250 Removed")
                else: self.reply("502 Unsupported synthetic command")
        except OSError:
            try: self.reply("550 Synthetic operation failed")
            except OSError: pass
        finally:
            if self.data_socket: self.data_socket.close()

    def path(self, argument):
        relative = posixpath.normpath(posixpath.join(self.cwd, unquote(argument))).lstrip("/")
        path = (self.server.root / relative).resolve()
        if not path.is_relative_to(self.server.root): raise OSError("Invalid fixture path")
        return path


def main():
    fixtures = BUILD_ROOT / "test-fixtures"
    fixtures.mkdir(parents=True, exist_ok=True)
    work = Path(tempfile.mkdtemp(prefix="ftp-", dir=fixtures)).resolve()
    (work / "server/ftp/beispiel").mkdir(parents=True)
    (work / "server/ftp/beispiel/obsolete.js").write_text("veraltet")
    server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), FtpFixture)
    server.daemon_threads = True
    server.root = work / "server"
    thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
    try:
        subprocess.run(["dotnet", "run", "--no-build", "--project", str(AREA_ROOT / "project/tests/MyChannelDeploy.Core.Tests.csproj"), "-c", "Release", "--", "--ftp-fixture", str(server.server_address[1]), str(work)], check=True, timeout=90)
    finally:
        server.shutdown(); server.server_close(); thread.join(timeout=5)
        remove_path(work, fixtures)


if __name__ == "__main__": main()
