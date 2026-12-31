"""Insert the Tsubasa form and protocol options into the verified upstream bundle."""
import json
from pathlib import Path

admin = Path('public/assets/admin')
bundle = (admin / 'assets/index-CEIYH7i8.js').read_bytes()
insertions = json.loads(Path(__file__).with_name('admin.json').read_text(encoding='utf-8'))
# Offsets refer to the original UTF-8 bytes. Work backwards to keep them stable.
for offset, fragment in reversed(insertions):
    bundle = bundle[:offset] + fragment.encode('utf-8') + bundle[offset:]
entry = json.loads((admin / 'manifest.json').read_text())['index.html']['file']
(admin / entry).write_bytes(bundle)
