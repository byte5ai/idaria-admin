#!/usr/bin/env python3
"""Converts a design board (.dc.html) into a static TSX reference.

Inline styles become Tailwind classes against the idaria theme, colors become
tokens and the 16 px strokes become <Icon>. The result is the literal markup of
the board; pages copy from it, nothing imports it.
"""
import html
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

VOID = {"input", "br", "img", "hr", "circle", "path", "rect", "stop", "polygon", "fegaussianblur", "link"}
SVG_TAGS = {"lineargradient": "linearGradient", "radialgradient": "radialGradient", "fegaussianblur": "feGaussianBlur"}
ATTRS = {
    "class": "className", "for": "htmlFor", "readonly": "readOnly", "tabindex": "tabIndex", "colspan": "colSpan",
    "rowspan": "rowSpan", "maxlength": "maxLength", "viewbox": "viewBox", "gradientunits": "gradientUnits",
    "stop-color": "stopColor", "stop-opacity": "stopOpacity", "stroke-width": "strokeWidth",
    "stroke-linecap": "strokeLinecap", "stroke-linejoin": "strokeLinejoin", "stddeviation": "stdDeviation",
    "preserveaspectratio": "preserveAspectRatio", "autocomplete": "autoComplete", "spellcheck": "spellCheck",
}
TOKENS = {
    "#0a0a0b": "ground", "#111113": "surface", "#19191c": "lit", "#222226": "line", "#2e2e33": "line-strong",
    "#f3efe6": "ink", "#a1a1aa": "text", "#85858d": "meta", "#55555c": "dim", "#1d1d21": "keycap",
    "#3fc1ee": "status-success", "#ffb547": "status-warning", "#ff6a55": "status-danger",
    "#0e0e10": "web-card", "rgba(243,239,230,.14)": "focus-ring", "transparent": "transparent",
}
FAMILY_MONO = "Geist Mono"
ICONS = json.load(open(Path(__file__).with_name("icon-names.json")))
ICON_BY_BODY = {v: k for k, v in ICONS.items()}


def px(v):
    return v[:-2] if v.endswith("px") else None


def token(c):
    return TOKENS.get(c.strip().lower().replace(" ", ""))


def arbitrary(prop, val):
    return f"[{prop}:{val.replace(' ', '_')}]"


def box(prefix, val):
    parts = val.split()
    if len(parts) == 1:
        t, r, b, l = parts * 4
    elif len(parts) == 2:
        t, r, b, l = parts[0], parts[1], parts[0], parts[1]
    elif len(parts) == 3:
        t, r, b, l = parts[0], parts[1], parts[2], parts[1]
    else:
        t, r, b, l = parts
    def n(x):
        return "0" if x == "0" else (x[:-2] if x.endswith("px") else f"[{x}]")
    if t == r == b == l:
        return [f"{prefix}-{n(t)}"]
    out = []
    if r == l:
        out.append(f"{prefix}x-{n(r)}")
    else:
        out += [f"{prefix}r-{n(r)}", f"{prefix}l-{n(l)}"]
    if t == b:
        out.append(f"{prefix}y-{n(t)}")
    else:
        out += [f"{prefix}t-{n(t)}", f"{prefix}b-{n(b)}"]
    return [c for c in out if not c.endswith("-0") or True]


SIMPLE = {
    ("display", "flex"): "flex", ("display", "inline-flex"): "inline-flex", ("display", "grid"): "grid",
    ("display", "block"): "block", ("display", "inline-block"): "inline-block", ("display", "inline"): "inline",
    ("display", "none"): "hidden", ("flex-direction", "column"): "flex-col", ("flex-wrap", "wrap"): "flex-wrap",
    ("align-items", "center"): "items-center", ("align-items", "flex-start"): "items-start",
    ("align-items", "flex-end"): "items-end", ("align-items", "baseline"): "items-baseline",
    ("align-items", "stretch"): "items-stretch", ("justify-content", "center"): "justify-center",
    ("justify-content", "space-between"): "justify-between", ("justify-content", "flex-end"): "justify-end",
    ("justify-content", "flex-start"): "justify-start", ("flex-shrink", "0"): "shrink-0",
    ("flex", "1"): "flex-1", ("white-space", "nowrap"): "whitespace-nowrap", ("white-space", "pre-wrap"): "whitespace-pre-wrap",
    ("white-space", "normal"): "whitespace-normal", ("white-space", "pre"): "whitespace-pre",
    ("text-overflow", "ellipsis"): "text-ellipsis", ("overflow", "hidden"): "overflow-hidden",
    ("overflow", "auto"): "overflow-auto", ("overflow-x", "auto"): "overflow-x-auto", ("overflow-y", "auto"): "overflow-y-auto",
    ("text-align", "left"): "text-left", ("text-align", "right"): "text-right", ("text-align", "center"): "text-center",
    ("vertical-align", "middle"): "align-middle", ("vertical-align", "top"): "align-top", ("cursor", "pointer"): "cursor-pointer",
    ("cursor", "not-allowed"): "cursor-not-allowed", ("position", "relative"): "relative", ("position", "absolute"): "absolute",
    ("position", "sticky"): "sticky", ("font-variant-numeric", "tabular-nums"): "tabular-nums",
    ("text-decoration", "none"): "no-underline", ("text-decoration", "underline"): "underline", ("border", "none"): "border-0",
    ("border", "0"): "border-0", ("outline", "none"): "outline-none", ("box-sizing", "border-box"): "", ("list-style", "none"): "list-none",
    ("overflow-wrap", "anywhere"): "wrap-anywhere", ("overflow-wrap", "break-word"): "wrap-break-word", ("border-collapse", "collapse"): "border-collapse",
    ("resize", "vertical"): "resize-y", ("resize", "none"): "resize-none", ("pointer-events", "none"): "pointer-events-none",
    ("font-weight", "300"): "font-light", ("font-weight", "400"): "font-normal", ("font-weight", "500"): "font-medium",
    ("font-weight", "600"): "font-semibold", ("font-weight", "200"): "font-extralight", ("box-shadow", "none"): "shadow-lit",
    ("background", "transparent"): "bg-transparent", ("background", "none"): "bg-transparent", ("background-color", "transparent"): "bg-transparent", ("align-self", "flex-start"): "self-start", ("align-self", "flex-end"): "self-end", ("align-items", "start"): "items-start",
    ("margin-top", "auto"): "mt-auto", ("overflow", "visible"): "overflow-visible", ("box-shadow", "0 0 0 4px rgba(243,239,230,.14)"): "ring-focus",
    ("align-self", "center"): "self-center", ("align-self", "stretch"): "self-stretch", ("inset", "0"): "inset-0",
    ("font-stretch", "108%"): "font-stretch-[108%]", ("color", "inherit"): "text-inherit",
}
RADII = {"2px": "rounded-editor", "4px": "rounded-small", "6px": "rounded-keycap", "8px": "rounded-menu", "10px": "rounded-control",
         "12px": "rounded-12", "14px": "rounded-panel", "16px": "rounded-card", "999px": "rounded-pill", "0": "rounded-none", "50%": "rounded-[50%]"}
DIM = {"width": "w", "height": "h", "min-width": "min-w", "min-height": "min-h", "max-width": "max-w", "max-height": "max-h",
       "top": "top", "left": "left", "right": "right", "bottom": "bottom", "gap": "gap"}
unknown = {}


def dim(prefix, v):
    if v == "100%":
        return f"{prefix}-full"
    p = px(v)
    if p is not None or v == "0":
        return f"{prefix}-{p if p is not None else '0'}"
    return f"{prefix}-[{v.replace(' ', '_')}]"


def side_border(side, v):
    m = re.match(r"(\d+)px\s+(solid|dashed)\s+(.+)", v)
    if not m:
        return [arbitrary(f"border-{side}" if side else "border", v)] if v not in ("none",) else ["border-0"]
    w, kind, c = m.groups()
    s = side[0] if side else ""
    base = f"border-{s}" if s else "border"
    out = [base if w == "1" else f"{base}-{w}"]
    t = token(c)
    if t:
        out.append(f"border-{s + '-' if s else ''}{t}")
    else:
        unknown[c] = unknown.get(c, 0) + 1
        out.append(f"border-{s + '-' if s else ''}[{c.replace(' ', '')}]")
    if kind == "dashed":
        out.append("border-dashed")
    return out


def classes(style, tag, is_control):
    decl = []
    for d in style.split(";"):
        if ":" in d:
            k, v = d.split(":", 1)
            decl.append((k.strip(), v.strip()))
    props = dict(decl)
    out = []
    for k, v in decl:
        if k == "font-family":
            if FAMILY_MONO in v:
                out.append("font-mono")
            continue
        if (k, v) in SIMPLE:
            if SIMPLE[(k, v)]:
                out.append(SIMPLE[(k, v)])
        elif k == "color":
            t = token(v)
            if v.lower() == "#0a0a0b":
                t = "on-primary"
            out.append(f"text-{t}" if t else arbitrary("color", v))
        elif k == "background" and "radial-gradient(farthest-side" in v:
            base = "card" if "#0E0E10" in v else "surface"
            kind = "xy" if "to bottom" in v else "x"
            head = "-head" if "38px" in v else ""
            out.append(f"scroll-shadow-{kind}-{base}{head}")
        elif k == "background" and v == "linear-gradient(90deg, #2E2E33, #F3EFE6)":
            out.append("bg-beam")
        elif k in ("background", "background-color"):
            t = token(v)
            if v.lower() == "#f3efe6":
                t = "primary"
            out.append(f"bg-{t}" if t else arbitrary(k, v))
            if not t:
                unknown[v] = unknown.get(v, 0) + 1
        elif k == "font-size" and px(v):
            out.append(f"text-{px(v)}")
        elif k == "line-height":
            out.append(f"leading-{px(v)}" if px(v) else f"leading-[{v}]")
        elif k == "letter-spacing":
            out.append(f"tracking-[{v}]")
        elif k == "padding":
            out += box("p", v)
        elif k == "margin":
            out += box("m", v)
        elif k.startswith("padding-") and px(v) is not None:
            out.append(f"p{k[8]}-{px(v)}")
        elif k.startswith("padding-") and v == "0":
            out.append(f"p{k[8]}-0")
        elif k.startswith("margin-") and (px(v) is not None or v == "0"):
            p = px(v) if v != "0" else "0"
            neg = p.startswith("-")
            out.append(f"{'-' if neg else ''}m{k[7]}-{p.lstrip('-')}")
        elif k == "margin-left" or k == "margin-right":
            out.append(f"m{k[7]}-{v}")
        elif k == "border-radius":
            out.append(RADII.get(v, f"rounded-[{v}]"))
        elif k == "border":
            out += side_border("", v)
        elif k in ("border-bottom", "border-top", "border-left", "border-right"):
            out += side_border(k[7:], v)
        elif k in DIM:
            out.append(dim(DIM[k], v))
        elif k == "flex" and re.match(r"^\d+ \d+ ", v):
            out.append(f"flex-[{v.replace(' ', '_')}]")
        elif k == "grid-template-columns":
            out.append(f"grid-cols-[{v.replace(' ', '_').replace(', ', ',').replace(',_', ',')}]")
        elif k == "opacity":
            out.append(f"opacity-[{v}]")
        elif k == "z-index":
            out.append(f"z-{v}")
        else:
            out.append(arbitrary(k, v))
            if k not in ("transform", "background-image", "background-size"):
                unknown[f"{k}:{v}"] = unknown.get(f"{k}:{v}", 0) + 1
    # Boards rely on the browser default content-box; Tailwind preflight does not.
    has_size = any(k in props for k in ("width", "height", "min-height", "min-width"))
    has_inset = any(k.startswith("padding") or k.startswith("border") for k in props) and not all(
        props.get(k) in (None, "0", "none") for k in props if k.startswith("padding") or k.startswith("border")
    )
    if has_size and has_inset and props.get("box-sizing") != "border-box" and tag != "button":
        out.append("box-content")
    return " ".join(dict.fromkeys(c for c in out if c))


def esc_text(t):
    return (t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("{", "&#123;").replace("}", "&#125;"))


class Node:
    def __init__(self, tag, attrs):
        self.tag, self.attrs, self.children = tag, dict(attrs), []


class P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root", [])
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs)
        self.stack[-1].children.append(n)
        if tag not in VOID:
            self.stack.append(n)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                break

    def handle_data(self, d):
        self.stack[-1].children.append(d)


def inner(n):
    out = ""
    for c in n.children:
        if isinstance(c, str):
            out += c
            continue
        a = "".join(f' {k}="{v}"' for k, v in c.attrs.items() if k not in ("stroke", "fill"))
        tag = c.tag
        out += f"<{tag}{a}></{tag}>"
    return out


def svg_color(n):
    s = n.attrs.get("stroke")
    return token(s) if s else None


def jsx_value(v):
    q = json.dumps(v, ensure_ascii=False)
    return q if '\\' not in q else "{" + q + "}"


def render(n, in_svg=False):
    if isinstance(n, str):
        return "" if not n.strip() and "\n" in n else esc_text(n)
    if n.tag == "svg" and n.attrs.get("viewbox") == "0 0 16 16":
        body = inner(n)
        name = ICON_BY_BODY.get(body)
        if name:
            size = n.attrs.get("width", "16")
            c = svg_color(n)
            cls = f' className="text-{c}"' if c else ""
            sw = n.attrs.get("stroke-width", "1.5")
            extra = f" strokeWidth={{{sw}}}" if sw != "1.5" else ""
            return f'<Icon name="{name}" size={{{size}}}{extra}{cls} />'
    if n.tag == "svg" and n.attrs.get("viewbox") == "0 32 150 150":
        size = n.attrs.get("width", "18")
        return f"<Mark size={{{size}}} />"
    tag = SVG_TAGS.get(n.tag, n.tag)
    attrs = []
    svg = in_svg or n.tag == "svg"
    style = None
    for k, v in n.attrs.items():
        if k == "style":
            style = v
            continue
        if k == "ref":
            continue
        name = ATTRS.get(k, k)
        if svg and k in ("fill", "stroke", "stop-color") and token(v or ""):
            v = f"var(--{token(v)})"
        if v is None or v == "":
            attrs.append(name)
        elif tag == "input" and k == "value":
            attrs.append(f"defaultValue={jsx_value(v)}")
        elif tag == "input" and k == "checked":
            attrs.append("defaultChecked")
        else:
            attrs.append(f"{name}={jsx_value(v)}")
    if style is not None:
        c = classes(style, n.tag, False)
        if c:
            attrs.append(f'className="{c}"')
    open_ = f"<{tag}{' ' + ' '.join(attrs) if attrs else ''}"
    if n.tag in VOID:
        return open_ + " />"
    kids = "".join(render(c, svg) for c in n.children)
    if tag == "textarea":
        attrs2 = open_ + f" defaultValue={jsx_value(''.join(c for c in n.children if isinstance(c, str)))}"
        return attrs2 + " />"
    return f"{open_}>{kids}</{tag}>"


def convert(path, out):
    src = open(path, encoding="utf8").read()
    body = re.search(r"<x-dc>(.*)</x-dc>", src, re.S).group(1)
    body = re.sub(r"<helmet>.*?</helmet>", "", body, flags=re.S)
    p = P()
    p.feed(body)
    els = [c for c in p.root.children if not isinstance(c, str)]
    jsx = "".join(render(c) for c in els)
    name = "".join(w.capitalize() for w in re.split(r"[-.]", Path(path).name.replace(".dc.html", "")))
    Path(out).write_text(
        '/* Generated by scripts/board-to-tsx.py from the design canvas. Reference only. */\n'
        'import { Icon, Mark } from "@/components/ui/icon";\n\n'
        f"export default function {name}() {{\n  return (\n    <>{jsx}</>\n  );\n}}\n",
        encoding="utf8",
    )


if __name__ == "__main__":
    src_dir, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    for f in sorted(src_dir.glob("*.dc.html")):
        if f.name.startswith("Tag-"):
            continue
        stem = f.name.replace(".dc.html", "").lower()
        convert(f, out_dir / f"{stem}.tsx")
    print("unknown:", sorted(unknown.items(), key=lambda x: -x[1])[:40], file=sys.stderr)
