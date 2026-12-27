"""Read just the required rows from Meta's published inference buffer."""
import io
from pathlib import Path
import sys
from urllib.request import Request, urlopen

import h5py
import numpy as np


class RemoteBuffer(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        self.pos = 0
        self.cache = {}
        with urlopen(Request(url, headers={"Range": "bytes=0-65535"}), timeout=60) as response:
            self.size = int(response.headers["Content-Range"].split("/")[-1])
            self.cache[0] = response.read()

    def seek(self, offset, whence=0):
        self.pos = offset + (0, self.pos, self.size)[whence]
        return self.pos

    def tell(self):
        return self.pos

    def readinto(self, buf):
        n = min(len(buf), self.size - self.pos)
        if n <= 0:
            return 0
        start = self.pos
        for base, block in self.cache.items():
            if base <= start and base + len(block) >= start + n:
                break
        else:
            base = start
            end = min(self.size, start + max(65536, n)) - 1
            request = Request(self.url, headers={"Range": f"bytes={start}-{end}"})
            with urlopen(request, timeout=90) as response:
                if response.headers.get("Content-Range") != f"bytes {start}-{end}/{self.size}":
                    raise IOError("Unexpected response for HDF5 byte range")
                block = response.read()
            self.cache[start] = block
        buf[:n] = block[start-base:start-base+n]
        self.pos += n
        return n


if __name__ == "__main__":
    with h5py.File(RemoteBuffer(sys.argv[1]), "r") as source:
        sample = {k: source[k][:20000] for k in ("next_qpos", "next_qvel", "action", "next_observation")}
    target = Path(".venv/weights/sample.npz")
    np.savez(target.with_suffix(".tmp.npz"), **sample)
    target.with_suffix(".tmp.npz").replace(target)
