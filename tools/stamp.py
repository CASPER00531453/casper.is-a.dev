"""Yayından önce çalıştır: python tools/stamp.py
Dosya adreslerine içerik damgası ekler; içerik değişince tarayıcı eski kopyayı kullanamaz."""
import glob, hashlib, json, os, re

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
h = lambda p: hashlib.sha256(open(p, "rb").read().replace(b"\r\n", b"\n")).hexdigest()[:8]
s = open("index.html", encoding="utf-8").read()
s = re.sub(r'href="styles\.css[^"]*"', f'href="styles.css?v={h("styles.css")}"', s)
s = re.sub(r'src="js/main\.js[^"]*"', f'src="js/main.js?v={h("js/main.js")}"', s)
a = s.index("{", s.index('<script type="importmap">')); b = s.index("</script>", a)
m = json.loads(s[a:b])
imp = {k: v for k, v in m["imports"].items() if not k.startswith("./")}
for f in sorted(glob.glob("js/*.js")):
    f = f.replace("\\", "/")
    if f != "js/main.js":
        imp["./" + f] = f"./{f}?v={h(f)}"
m["imports"] = imp
body = "\n".join("    " + l for l in json.dumps(m, indent=2).splitlines()).strip()
s = s[:a] + body + "\n  " + s[b:]
open("index.html", "w", encoding="utf-8", newline="\n").write(s)
print("damgalandı:", len(imp), "adres")
