import json, base64, hashlib, re
from pathlib import Path

src = Path(r"C:\Users\D.Madhushini\Downloads\OneDrive_2026-12-30\json files")
out = src / "photos_unique"
out.mkdir(exist_ok=True)
types = {"/9j/": "jpg", "iVBOR": "png", "R0lGOD": "gif", "UklGR": "webp"}
count = 0
duplicates = 0
thumbnails = 0
seen = set()  # hashes of photos already saved, across all JSON files

def walk(x, name):
    global count, duplicates, thumbnails
    if isinstance(x, dict):
        for k, v in x.items():
            # "thumb" is a small copy of the full-size photo in "blob"
            if k == "thumb" and x.get("blob"):
                thumbnails += 1
                continue
            walk(v, name)
    elif isinstance(x, list):
        for v in x:
            walk(v, name)
    elif isinstance(x, str) and len(x) > 200:
        s = re.sub(r"^data:image/[^,]+,", "", x.strip())
        for start, ext in types.items():
            if s.startswith(start):
                s = re.sub(r"\s", "", s)
                s += "=" * (-len(s) % 4)
                data = base64.b64decode(s)
                digest = hashlib.sha256(data).digest()
                if digest in seen:
                    duplicates += 1
                    break
                seen.add(digest)
                count += 1
                (out / f"{name}_{count}.{ext}").write_bytes(data)
                break

for f in sorted(src.glob("*.json")):
    walk(json.loads(f.read_text(encoding="utf-8-sig")), f.stem)

print(count, "photos saved in", out)
print("Skipped", duplicates, "exact duplicates and", thumbnails, "thumbnails")
