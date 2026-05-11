#!/usr/bin/env bash
# Bake src/index.template.html + vendored libs + src/app.js into a single index.html.
# No dependencies beyond /usr/bin/env python3.
set -euo pipefail
cd "$(dirname "$0")"

python3 - <<'PY'
import pathlib
root = pathlib.Path(".")
tmpl = (root / "src" / "index.template.html").read_text(encoding="utf-8")
qr   = (root / "vendor" / "qrcode.min.js").read_text(encoding="utf-8")
js   = (root / "vendor" / "jsQR.js").read_text(encoding="utf-8")
app  = (root / "src" / "app.js").read_text(encoding="utf-8")
fav  = (root / "assets" / "favicon-256.b64").read_text(encoding="utf-8").strip()

out = (
    tmpl
    .replace("/*__VENDOR_QRCODE__*/", qr)
    .replace("/*__VENDOR_JSQR__*/",   js)
    .replace("/*__APP_JS__*/",        app)
    .replace("__FAVICON_B64__",       fav)
)
(root / "index.html").write_text(out, encoding="utf-8")
print("wrote index.html ({:,} bytes)".format(len(out.encode("utf-8"))))
PY
