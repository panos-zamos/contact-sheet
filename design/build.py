# Generates the .dc.html artboards. Kept in the repo so the canvas can be re-seeded.
import pathlib, json

OUT = pathlib.Path(".")

DARK = dict(ground="#0c0b09", panel="#100e0d", raised="#191614", line="#2b2724",
            line2="#3a3531", text="#f0ece4", dim="#a09890", faint="#6b645c",
            accent="#e8913a", onAccent="#14100c", shadow="0 1px 0 rgba(255,255,255,.04)")
LIGHT = dict(ground="#f7f4ee", panel="#f0ece4", raised="#ffffff", line="#ddd6ca",
             line2="#c6bcac", text="#1c1916", dim="#57504734", faint="#8b8378",
             accent="#a4551a", onAccent="#ffffff", shadow="0 1px 2px rgba(28,25,22,.06)")
LIGHT["dim"] = "#5f584f"

FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?'
         'family=Archivo:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap">')

def shell(p, body, w, h, extra_css=""):
    return f'''<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
  {FONTS}
  <style>
    body {{ margin: 0; background: {p['ground']}; color: {p['text']};
           font-family: 'Archivo', system-ui, -apple-system, sans-serif;
           -webkit-font-smoothing: antialiased; }}
    a {{ color: {p['accent']}; }} a:hover {{ color: {p['accent']}; opacity: .8; }}
    .mono {{ font-family: 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace; }}
    .st {{ display: flex; flex-direction: column; align-items: center; position: relative; }}
    .kids {{ display: flex; gap: 18px; margin-top: 26px; position: relative; }}
    .kids::before {{ content: ""; position: absolute; left: 50%; top: -26px;
                    width: 1px; height: 13px; background: {p['line2']}; }}
    .kids::after {{ content: ""; position: absolute; top: -13px;
                   left: var(--rl); right: var(--rr); height: 1px; background: {p['line2']}; }}
    .kids > .st::before {{ content: ""; position: absolute; top: -13px; left: 50%;
                          width: 1px; height: 13px; background: {p['line2']}; }}
    .kids.one::after {{ display: none; }}
    {extra_css}
  </style>
</helmet>
{body}
</x-dc>
</body>
</html>
'''

# ---------------------------------------------------------------- small parts
def label(p, txt, colour=None):
    return (f'<div class="mono" style="font-size:10px;letter-spacing:.1em;'
            f'color:{colour or p["faint"]};text-transform:uppercase">{txt}</div>')

def glyph(kind, colour, size=13):
    """One shape per state, so state never rests on colour alone."""
    s = f'width:{size}px;height:{size}px;flex:none'
    if kind == "ready":      # filled square
        return f'<svg viewBox="0 0 12 12" style="{s}"><rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="{colour}"/></svg>'
    if kind == "running":    # hollow square
        return f'<svg viewBox="0 0 12 12" style="{s}"><rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="none" stroke="{colour}" stroke-width="1.4"/></svg>'
    if kind == "held":       # square with a bar across - withheld, not broken
        return f'<svg viewBox="0 0 12 12" style="{s}"><rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="none" stroke="{colour}" stroke-width="1.4"/><line x1="1.5" y1="6" x2="10.5" y2="6" stroke="{colour}" stroke-width="1.4"/></svg>'
    if kind == "error":      # triangle
        return f'<svg viewBox="0 0 12 12" style="{s}"><path d="M6 1.5 11 10.5H1z" fill="none" stroke="{colour}" stroke-width="1.4" stroke-linejoin="round"/></svg>'
    if kind == "gone":       # dashed square
        return f'<svg viewBox="0 0 12 12" style="{s}"><rect x="1.5" y="1.5" width="9" height="9" rx="1" fill="none" stroke="{colour}" stroke-width="1.4" stroke-dasharray="2.6 2.2"/></svg>'
    return ""

def frame(p, img, nid, selected=False, w=96):
    ring = f'2px solid {p["accent"]}' if selected else f'1px solid {p["line"]}'
    mark = (f'<div style="position:absolute;top:-1px;left:-1px;width:0;height:0;'
            f'border-top:9px solid {p["accent"]};border-right:9px solid transparent"></div>') if selected else ""
    name = f'{nid}' + (' ‹ selected' if selected else '')
    return f'''<div class="st" style="width:{w}px">
  <div style="position:relative;width:{w}px;height:{w}px;border:{ring};border-radius:2px;overflow:hidden;background:{p['raised']}">
    <img src="{img}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">{mark}
  </div>
  <div class="mono" style="margin-top:6px;font-size:9.5px;letter-spacing:.09em;color:{p['accent'] if selected else p['faint']}">{name}</div>
</div>'''

def running_frame(p, nid, elapsed, w=96):
    return f'''<div class="st" style="width:{w}px">
  <div style="width:{w}px;height:{w}px;border:1px dashed {p['line2']};border-radius:2px;background:{p['panel']};
              display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px">
    {glyph("running", p['dim'], 12)}
    <div class="mono" style="font-size:9px;letter-spacing:.06em;color:{p['dim']}">Pending</div>
    <div class="mono" style="font-size:13px;color:{p['text']};font-variant-numeric:tabular-nums">{elapsed}</div>
  </div>
  <div class="mono" style="margin-top:6px;font-size:9.5px;letter-spacing:.09em;color:{p['faint']}">{nid}</div>
</div>'''

def held_frame(p, nid, line1, line2, w=96):
    return f'''<div class="st" style="width:{w}px">
  <div style="width:{w}px;height:{w}px;border:1px solid {p['line']};border-radius:2px;background:{p['panel']};
              display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:6px;box-sizing:border-box">
    {glyph("held", p['dim'], 12)}
    <div style="font-size:9.5px;line-height:1.25;color:{p['dim']};text-align:center">{line1}</div>
    <div style="font-size:9.5px;color:{p['accent']};text-decoration:underline;text-underline-offset:2px">{line2}</div>
  </div>
  <div class="mono" style="margin-top:6px;font-size:9.5px;letter-spacing:.09em;color:{p['faint']}">{nid}</div>
</div>'''

def button(p, txt, primary=False, hint=None):
    if primary:
        st = f'background:{p["accent"]};color:{p["onAccent"]};border:1px solid {p["accent"]}'
    else:
        st = f'background:transparent;color:{p["text"]};border:1px solid {p["line2"]}'
    h = f'<span class="mono" style="margin-left:8px;opacity:.6;font-size:10px">{hint}</span>' if hint else ""
    return (f'<button style="{st};border-radius:3px;padding:9px 16px;font:inherit;font-size:13px;'
            f'font-weight:500;cursor:pointer;display:inline-flex;align-items:center">{txt}{h}</button>')

def kv(p, k, v):
    return (f'<div style="display:flex;flex-direction:column;gap:3px">{label(p,k)}'
            f'<div class="mono" style="font-size:12.5px;color:{p["text"]}">{v}</div></div>')

# ---------------------------------------------------------------- main screen
def screen(p, mode):
    tree = f'''
<div class="st">
  {frame(p, "n001.jpg", "001")}
  <div class="kids" style="--rl:14.8%;--rr:14.8%">
    {frame(p, "n002.jpg", "002")}
    <div class="st">
      {frame(p, "n003.jpg", "003", selected=True)}
      <div class="kids" style="--rl:22.9%;--rr:22.9%">
        {running_frame(p, "005", "0:04")}
        {held_frame(p, "006", "Request<br>moderated", "Edit prompt")}
      </div>
    </div>
    {frame(p, "n004.jpg", "004")}
  </div>
</div>'''

    sheet = f'''
<aside style="width:384px;flex:none;background:{p['panel']};border-right:1px solid {p['line']};
              display:flex;flex-direction:column;box-sizing:border-box">
  <header style="padding:20px 24px 14px;border-bottom:1px solid {p['line']};display:flex;
                 align-items:baseline;justify-content:space-between">
    <div style="display:flex;align-items:baseline;gap:10px">
      <div style="font-size:15px;font-weight:600;letter-spacing:-.01em;color:{p['text']}">Contact Sheet</div>
      {label(p, "the sheet")}
    </div>
    <div class="mono" style="font-size:10.5px;color:{p['faint']}">6 frames</div>
  </header>
  <div style="padding:10px 24px;border-bottom:1px solid {p['line']};display:flex;gap:8px;align-items:flex-start">
    {glyph("gone", p['faint'], 11)}
    <div style="font-size:11px;line-height:1.45;color:{p['faint']}">Images are kept for 24 hours after your
      last visit. Download anything you want to keep.</div>
  </div>
  <div style="flex:1;padding:30px 24px;overflow:auto">{tree}</div>
  <div style="padding:12px 24px;border-top:1px solid {p['line']};display:flex;justify-content:space-between">
    {label(p, "spent this session")}
    <div class="mono" style="font-size:10.5px;color:{p['dim']}">15¢ · 1985 credits left</div>
  </div>
</aside>'''

    stage = f'''
<main style="flex:1;display:flex;flex-direction:column;min-width:0;box-sizing:border-box">
  <header style="padding:20px 40px 0;display:flex;align-items:center;justify-content:space-between">
    <div class="mono" style="font-size:11px;color:{p['faint']};letter-spacing:.06em">001 › 003</div>
    <div style="display:flex;align-items:center;gap:8px">
      {glyph("ready", p['accent'], 11)}
      <div class="mono" style="font-size:11px;letter-spacing:.08em;color:{p['dim']};text-transform:uppercase">Stored</div>
    </div>
  </header>
  <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:24px 40px;min-height:0">
    <img src="stage.jpg" alt="A red enamel coffee pot on a white windowsill"
         style="max-height:100%;max-width:100%;object-fit:contain;border:1px solid {p['line']};border-radius:2px;display:block">
  </div>
  <div style="padding:0 40px 26px;display:flex;flex-direction:column;gap:18px">
    <div style="display:flex;flex-direction:column;gap:7px;max-width:760px">
      {label(p, "prompt")}
      <div style="font-size:15px;line-height:1.5;color:{p['text']}">a red enamel coffee pot on a white windowsill,
        softer light</div>
      <div style="font-size:11.5px;color:{p['faint']}">Upsampling is off, so this is exactly what ran.</div>
    </div>
    <div style="display:flex;gap:44px;align-items:flex-end;justify-content:space-between;flex-wrap:wrap">
      <div style="display:flex;gap:44px">
        {kv(p, "seed", "42")}
        {kv(p, "cost", "3 credits · 3¢")}
        {kv(p, "model", "flux-2-pro")}
        {kv(p, "size", "1024 × 1024")}
      </div>
      <div style="display:flex;gap:10px">
        {button(p, "Edit this", primary=True)}
        {button(p, "Vary this")}
        {button(p, "Download")}
      </div>
    </div>
  </div>
</main>'''

    bar = f'''
<footer style="height:78px;flex:none;border-top:1px solid {p['line']};background:{p['panel']};
               display:flex;align-items:center;gap:16px;padding:0 40px;box-sizing:border-box">
  <div style="display:flex;align-items:center;gap:9px;padding:6px 12px 6px 6px;border:1px solid {p['line2']};
              border-radius:999px;flex:none">
    <img src="n003.jpg" alt="" style="width:24px;height:24px;border-radius:50%;object-fit:cover;display:block">
    <span class="mono" style="font-size:11px;color:{p['dim']}">editing 003</span>
  </div>
  <input type="text" placeholder="Describe the change…"
         style="flex:1;min-width:0;background:{p['ground']};border:1px solid {p['line2']};border-radius:3px;
                padding:12px 14px;font:inherit;font-size:14px;color:{p['text']}">
  {button(p, "Generate", primary=True, hint="⌘↵")}
</footer>'''

    return shell(p, f'''<div style="width:1440px;height:900px;display:flex;flex-direction:column;
     background:{p['ground']};color:{p['text']}">
  <div style="flex:1;display:flex;min-height:0">{sheet}{stage}</div>
  {bar}
</div>''', 1440, 900)

(OUT / "Main.dc.html").write_text(screen(DARK, "dark"))
(OUT / "Lightbox.dc.html").write_text(screen(LIGHT, "light"))
print("Main.dc.html, Lightbox.dc.html")

# ---------------------------------------------------------------- node states
def state_cell(p, visual, status, observed, meaning, action):
    obs = (f'<span class="mono" style="font-size:9px;letter-spacing:.08em;padding:2px 6px;border:1px solid {p["line2"]};'
           f'border-radius:2px;color:{p["faint"]}">{observed}</span>') if observed else ""
    act = (f'<div style="font-size:12px;color:{p["accent"]};text-decoration:underline;'
           f'text-underline-offset:3px">{action}</div>') if action else ""
    return f'''<div style="display:flex;gap:18px;align-items:flex-start">
  <div style="flex:none">{visual}</div>
  <div style="display:flex;flex-direction:column;gap:7px;padding-top:2px">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <div class="mono" style="font-size:11.5px;letter-spacing:.07em;color:{p['text']}">{status}</div>{obs}
    </div>
    <div style="font-size:12.5px;line-height:1.5;color:{p['dim']};max-width:250px">{meaning}</div>
    {act}
  </div>
</div>'''

def node_states(p):
    def plain(kind, w1, w2=None):
        inner = f'{glyph(kind, p["dim"], 13)}<div style="font-size:9.5px;line-height:1.25;color:{p["dim"]};text-align:center">{w1}</div>'
        if w2:
            inner += f'<div style="font-size:9.5px;color:{p["accent"]};text-decoration:underline;text-underline-offset:2px">{w2}</div>'
        return (f'<div style="width:96px;height:96px;border:1px solid {p["line"]};border-radius:2px;background:{p["panel"]};'
                f'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:6px;box-sizing:border-box">{inner}</div>')

    cells = [
        state_cell(p, running_frame(p, "", "0:04").replace('margin-top:6px', 'display:none;margin-top:6px'),
                   "Pending", "observed",
                   "The job is queued or running. The elapsed time is the only number the app can honestly show, so it is the only thing that moves.", None),
        state_cell(p, frame(p, "n001.jpg", "").replace('margin-top:6px', 'display:none;margin-top:6px'),
                   "Ready → Stored", "observed",
                   "The bytes are on our disk and the delivery URL was never sent to the browser. The sheet only draws an image for Stored.", "Edit this · Vary this"),
        state_cell(p, plain("held", "Request<br>moderated", "Edit prompt"),
                   "Request Moderated", None,
                   "The prompt was refused before any compute ran. Nothing was charged. This is an ordinary event, so the card is neutral and carries no red.", "Edit the prompt"),
        state_cell(p, plain("held", "Content<br>moderated", "Edit prompt"),
                   "Content Moderated", None,
                   "The image was made and then withheld. Different from the one above, and it costs money, so the card says which happened.", "Edit the prompt"),
        state_cell(p, plain("error", "Failed", "Try again"),
                   "Error", None,
                   "The generation failed. This one is a failure and is allowed to look like one — a triangle and the word, never colour alone.", "Try again"),
        state_cell(p, plain("gone", "Expired", "Run again"),
                   "Task not found", None,
                   "The task aged out on the vendor side. The prompt and the seed are still ours, so the node offers to run it again.", "Run it again"),
        state_cell(p, frame(p, "n003.jpg", "", selected=True).replace('margin-top:6px', 'display:none;margin-top:6px'),
                   "Selected", None,
                   "Not an API state. A two pixel ring plus a corner notch, so selection reads without colour, and aria-selected carries it to a screen reader.", None),
    ]
    grid = "".join(f'<div>{c}</div>' for c in cells)
    return shell(p, f'''<div style="width:1180px;min-height:800px;background:{p['ground']};color:{p['text']};
     padding:44px 48px;box-sizing:border-box;display:flex;flex-direction:column;gap:30px">
  <div style="display:flex;flex-direction:column;gap:9px">
    <div style="font-size:22px;font-weight:600;letter-spacing:-.015em">Every state a frame can be in</div>
    <div style="font-size:13.5px;line-height:1.55;color:{p['dim']};max-width:720px">One shape and one word for each, so
      none of them depends on colour. The two moderation states are deliberately as calm as Ready — they are ordinary
      events, not failures.</div>
  </div>
  <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:34px 44px">{grid}</div>
  <div style="margin-top:6px;padding:16px 18px;border:1px solid {p['line']};border-radius:3px;background:{p['panel']};
              display:flex;gap:12px;align-items:flex-start;max-width:820px">
    {glyph("gone", p['faint'], 13)}
    <div style="font-size:12.5px;line-height:1.55;color:{p['dim']}">
      <strong style="color:{p['text']};font-weight:600">Reasoning and Generating are not drawn.</strong>
      The API documents them, but across three real generations — including a 4 MP job polled every 250 ms for 17
      seconds — the status went straight from Pending to Ready, and <span class="mono">progress</span> and
      <span class="mono">preview</span> were null on every poll. There is no progress bar here because there is no
      real number to drive one.</div>
  </div>
</div>''', 1180, 800)

(OUT / "NodeStates.dc.html").write_text(node_states(DARK))
print("NodeStates.dc.html")

# ---------------------------------------------------------------- tree shapes
def row(p, depth, img, nid, state, selected=False, last=False):
    pad = 14 + depth * 22
    ring = f'1px solid {p["accent"]}' if selected else f'1px solid {p["line"]}'
    thumb = (f'<img src="{img}" alt="" style="width:30px;height:30px;border:{ring};border-radius:2px;'
             f'object-fit:cover;display:block;flex:none">') if img else (
             f'<div style="width:30px;height:30px;border:1px dashed {p["line2"]};border-radius:2px;flex:none;'
             f'display:flex;align-items:center;justify-content:center">{glyph("running", p["faint"], 10)}</div>')
    bg = f'background:{p["raised"]};' if selected else ""
    return f'''<div style="display:flex;align-items:center;gap:10px;padding:5px 10px 5px {pad}px;{bg}border-radius:3px">
  {thumb}
  <div class="mono" style="font-size:10.5px;color:{p['accent'] if selected else p['text']}">{nid}</div>
  <div class="mono" style="font-size:9.5px;color:{p['faint']};margin-left:auto">{state}</div>
</div>'''

def tree_shapes(p):
    col_a = f'''<div class="st">
  {frame(p, "n001.jpg", "001", w=64)}
  <div class="kids" style="--rl:16.5%;--rr:16.5%;gap:12px">
    {frame(p, "n002.jpg", "002", w=64)}
    <div class="st">{frame(p, "n003.jpg", "003", selected=True, w=64)}
      <div class="kids" style="--rl:23.7%;--rr:23.7%;gap:12px">
        {frame(p, "n004.jpg", "005", w=64)}{frame(p, "n001.jpg", "006", w=64)}
      </div>
    </div>
    {frame(p, "n004.jpg", "004", w=64)}
  </div>
</div>'''

    col_b = "".join([
        row(p, 0, "n001.jpg", "001", "stored"),
        row(p, 1, "n002.jpg", "002", "stored"),
        row(p, 1, "n003.jpg", "003", "stored", selected=True),
        row(p, 2, None, "005", "0:04"),
        row(p, 2, "n001.jpg", "006", "moderated"),
        row(p, 1, "n004.jpg", "004", "stored"),
    ])

    branch_mark = (f'<div style="display:flex;align-items:center;gap:8px;padding:3px 10px 3px 36px">'
                   f'<div style="height:1px;width:14px;background:{p["accent"]}"></div>'
                   f'<div class="mono" style="font-size:9px;letter-spacing:.08em;color:{p["accent"]}">3 BRANCHES</div></div>')
    branch_mark2 = (f'<div style="display:flex;align-items:center;gap:8px;padding:3px 10px 3px 58px">'
                    f'<div style="height:1px;width:14px;background:{p["accent"]}"></div>'
                    f'<div class="mono" style="font-size:9px;letter-spacing:.08em;color:{p["accent"]}">2 BRANCHES</div></div>')
    col_c = "".join([
        row(p, 0, "n001.jpg", "001", "stored"), branch_mark,
        f'<div style="border-left:2px solid {p["line2"]};margin-left:26px">',
        row(p, 0, "n002.jpg", "002", "stored"),
        row(p, 0, "n003.jpg", "003", "stored", selected=True), branch_mark2,
        f'<div style="border-left:2px solid {p["line2"]};margin-left:26px">',
        row(p, 0, None, "005", "0:04"),
        row(p, 0, "n001.jpg", "006", "moderated"),
        '</div>',
        row(p, 0, "n004.jpg", "004", "stored"),
        '</div>',
    ])

    def col(title, axis, body, good, bad):
        return f'''<div style="display:flex;flex-direction:column;gap:16px;width:368px">
  <div style="display:flex;flex-direction:column;gap:6px">
    <div style="font-size:15px;font-weight:600;color:{p['text']}">{title}</div>
    {label(p, axis)}
  </div>
  <div style="border:1px solid {p['line']};border-radius:3px;background:{p['panel']};padding:22px 14px;
              min-height:330px;display:flex;justify-content:center;align-items:flex-start">
    <div style="width:100%">{body}</div>
  </div>
  <div style="display:flex;flex-direction:column;gap:7px">
    <div style="font-size:12px;line-height:1.5;color:{p['dim']}"><span style="color:{p['accent']}">+</span> {good}</div>
    <div style="font-size:12px;line-height:1.5;color:{p['dim']}"><span style="color:{p['faint']}">−</span> {bad}</div>
  </div>
</div>'''

    return shell(p, f'''<div style="width:1240px;min-height:660px;background:{p['ground']};color:{p['text']};
     padding:44px 48px;box-sizing:border-box;display:flex;flex-direction:column;gap:30px">
  <div style="display:flex;flex-direction:column;gap:9px">
    <div style="font-size:22px;font-weight:600;letter-spacing:-.015em">Three ways to draw the sheet</div>
    <div style="font-size:13.5px;line-height:1.55;color:{p['dim']};max-width:760px">§9 asks for a top-down tree with
      siblings side by side, so a branch point looks like a branch point. That is the left column, and it is the one
      that runs out of width first. Pick one.</div>
  </div>
  <div style="display:flex;gap:44px">
    {col("Top-down", "as the spec is written", col_a,
         "A branch point is unmistakable. It looks like a contact sheet.",
         "Width grows with the widest generation. Four siblings and a 384px panel already fight. Needs horizontal scroll, and the DOM order stops matching the reading order, which costs work to keep accessible.")}
    {col("Indented outline", "scales, and is a real treeview", col_b,
         "Grows downward for ever. Maps straight onto role=tree with aria-level and aria-expanded, so the keyboard and screen reader behaviour is nearly free.",
         "A branch reads as an indent, not as a branch. The core claim of §1 gets quieter.")}
    {col("Outline with branch marks", "the hybrid", col_c,
         "Keeps the outline's scaling and its accessibility, and puts the branch back on screen as a marked rail with a count.",
         "One more thing to draw, and the marks add noise on a deep tree.")}
  </div>
</div>''', 1240, 660)

(OUT / "TreeShapes.dc.html").write_text(tree_shapes(DARK))
print("TreeShapes.dc.html")

# ------------------------------------------------------- alternate directions
def sketch(fonts, css_font, mono, pal, name, axis, tradeoff, extra=""):
    g, pn, ln, tx, dm, ft, ac = (pal[k] for k in ("ground","panel","line","text","dim","faint","accent"))
    def blk(w, h, r=2, fill=None):
        return f'<div style="width:{w};height:{h};background:{fill or pn};border:1px solid {ln};border-radius:{r}px"></div>'
    tree = f'''<div style="display:flex;flex-direction:column;align-items:center;gap:0">
  {blk("56px","56px")}
  <div style="width:1px;height:16px;background:{ln}"></div>
  <div style="display:flex;gap:14px;align-items:flex-start">
    <div style="display:flex;flex-direction:column;align-items:center">{blk("48px","48px")}</div>
    <div style="display:flex;flex-direction:column;align-items:center">
      <div style="width:48px;height:48px;background:{pn};border:2px solid {ac};border-radius:2px"></div>
      <div style="width:1px;height:14px;background:{ln}"></div>
      <div style="display:flex;gap:10px">{blk("40px","40px")}{blk("40px","40px")}</div>
    </div>
    <div style="display:flex;flex-direction:column;align-items:center">{blk("48px","48px")}</div>
  </div>
</div>'''
    return f'''<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
  {fonts}
  <style>
    body {{ margin: 0; background: {g}; color: {tx};
           font-family: {css_font}; -webkit-font-smoothing: antialiased; }}
    a {{ color: {ac}; }} a:hover {{ color: {ac}; opacity: .8; }}
    .m {{ font-family: {mono}; }}
    {extra}
  </style>
</helmet>
<div style="width:1000px;height:700px;background:{g};color:{tx};display:flex;flex-direction:column">
  <div style="flex:1;display:flex;min-height:0">
    <aside style="width:290px;flex:none;background:{pn};border-right:1px solid {ln};padding:22px;box-sizing:border-box;
                  display:flex;flex-direction:column;gap:22px">
      <div style="display:flex;align-items:baseline;justify-content:space-between">
        <div style="font-size:16px;font-weight:600">Contact Sheet</div>
        <div class="m" style="font-size:9.5px;letter-spacing:.1em;color:{ft};text-transform:uppercase">sheet</div>
      </div>
      {tree}
    </aside>
    <main style="flex:1;display:flex;flex-direction:column;padding:22px 30px;box-sizing:border-box;gap:16px;min-width:0">
      <div style="flex:1;display:flex;align-items:center;justify-content:center;min-height:0">
        <div style="width:270px;height:270px;background:{pn};border:1px solid {ln};border-radius:2px"></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div class="m" style="font-size:9.5px;letter-spacing:.1em;color:{ft};text-transform:uppercase">prompt</div>
        <div style="font-size:15px;line-height:1.45;color:{tx}">a red enamel coffee pot on a white windowsill</div>
        <div style="display:flex;gap:26px;margin-top:6px">
          <div class="m" style="font-size:11px;color:{dm}">seed 42</div>
          <div class="m" style="font-size:11px;color:{dm}">3 credits</div>
          <div class="m" style="font-size:11px;color:{dm}">flux-2-pro</div>
        </div>
      </div>
    </main>
  </div>
  <footer style="height:64px;flex:none;border-top:1px solid {ln};background:{pn};display:flex;align-items:center;
                 gap:14px;padding:0 30px;box-sizing:border-box">
    <div style="flex:1;height:38px;background:{g};border:1px solid {ln};border-radius:2px"></div>
    <div style="background:{ac};color:{g};padding:10px 20px;border-radius:2px;font-size:13px;font-weight:600">Generate</div>
  </footer>
  <div style="flex:none;border-top:1px solid {ln};padding:18px 30px;background:{g}">
    <div style="font-size:15px;font-weight:600;margin-bottom:5px">{name}</div>
    <div style="font-size:12.5px;line-height:1.5;color:{dm};max-width:820px">{axis}
      <span style="color:{ft}"> — {tradeoff}</span></div>
  </div>
</div>
</x-dc>
</body>
</html>
'''

ARCHIVE = dict(ground="#faf7f1", panel="#f2ece1", line="#ddd2bf", text="#1a1714",
               dim="#5a5148", faint="#8d8375", accent="#a8332a")
INSTRUMENT = dict(ground="#fafaf9", panel="#f2f2f0", line="#d6d3d1", text="#0c0a09",
                  dim="#57534e", faint="#8a8580", accent="#2f5fd0")

(OUT / "DirectionArchive.dc.html").write_text(sketch(
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Spectral:wght@400;600&family=IBM+Plex+Mono:wght@400&display=swap">',
    "'Spectral', Georgia, serif", "'IBM Plex Mono', ui-monospace, monospace", ARCHIVE,
    "Archive / Taxonomy",
    "Leans on the real claim of §1 — nothing is ever lost. Paper ground, editorial serif, the tree drawn as a hairline taxonomy plate, metadata set as marginalia.",
    "a scholarly surface on a tool that produces an image in three seconds can read as slower than it is."))

(OUT / "DirectionInstrument.dc.html").write_text(sketch(
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">',
    "'IBM Plex Sans', system-ui, sans-serif", "'IBM Plex Mono', ui-monospace, monospace", INSTRUMENT,
    "Instrument",
    "A precision tool. Strict grid, neutral greys, one signal colour used sparingly, dense monospace metadata, no ornament.",
    "the most conventional of the three, so it differentiates least — and differentiation is half of what a portfolio piece is for."))

print("DirectionArchive.dc.html, DirectionInstrument.dc.html")

canvas = {
  "artboards": [
    {"file": "Main.dc.html",       "x": 0,    "y": 0,    "w": 1440, "h": 900, "title": "Darkroom — dark",  "page": "page-1"},
    {"file": "Lightbox.dc.html",   "x": 1560, "y": 0,    "w": 1440, "h": 900, "title": "Lightbox — light", "page": "page-1"},
    {"file": "NodeStates.dc.html", "x": 0,    "y": 1060, "w": 1180, "h": 1180, "title": "Node states",      "page": "page-1"},
    {"file": "TreeShapes.dc.html", "x": 1320, "y": 1060, "w": 1240, "h": 820, "title": "Tree shapes",      "page": "page-1"},
    {"file": "DirectionArchive.dc.html",    "x": 0,    "y": 0, "w": 1000, "h": 700, "title": "Direction — Archive",    "page": "page-2"},
    {"file": "DirectionInstrument.dc.html", "x": 1120, "y": 0, "w": 1000, "h": 700, "title": "Direction — Instrument", "page": "page-2"}
  ],
  "annotations": [
    {"id": "pick-direction", "x": 0, "y": -150, "w": 620, "page": "page-1",
     "text": "You skipped the direction question, so this page is the leading candidate — Darkroom in dark, Lightbox in light, one amber accent, same palette defined once.\n\nThe other two directions are on page 2. Pick one and I build it."},
    {"id": "tree-concern", "x": 1320, "y": 890, "w": 460, "page": "page-1",
     "text": "You said the tree rendering could be a problem. You were right — this artboard is the answer. Three options, honest trade-offs. My pick is the third."},
    {"id": "alt-note", "x": 0, "y": -130, "w": 560, "page": "page-2",
     "text": "Lower fidelity on purpose. These exist to settle the direction, not to be built. Say the word and either one becomes the real screen."}
  ],
  "pages": [{"id": "page-1", "name": "Contact Sheet"}, {"id": "page-2", "name": "Other directions"}],
  "launch": {"view": "canvas", "page": "page-1"}
}
(OUT / "canvas.json").write_text(json.dumps(canvas, indent=2))
print("canvas.json")
