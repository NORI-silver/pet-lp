import json, os, subprocess, sys
sys.path.insert(0, "tools")
pj = "tools/photo_permits.json"
A = json.load(open(pj, encoding="utf-8"))
have = {(x["cat"], x["id"]) for x in A["permits"]}
new = json.load(open("/tmp/zp-permits.json", encoding="utf-8"))
add = [x for x in new if (x["cat"], x["id"]) not in have]
A["permits"].extend(add)
with open(pj, "w", encoding="utf-8") as f:
    json.dump(A, f, ensure_ascii=False, indent=1); f.write("\n")
print("ZP permits added", len(add), "of", len(new))
sys.argv = ["photo_import.py", "/tmp/zp_pkg"]
import photo_import
photo_import.main()
