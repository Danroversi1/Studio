"""Render the public risk tables as an SVG with common axes. No plotting packages."""
import csv
from pathlib import Path
import sys


def read(suffix):
    with (Path(sys.argv[1]) / ("receipt-recall-v2." + suffix)).open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


def label(x, y, value, size=15, weight=400, anchor="start", color="#26354a"):
    print(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" '
          f'text-anchor="{anchor}" fill="{color}">{value}</text>')


if __name__ == "__main__":
    points = read("risk.csv")
    methods = {"lexical": "Word overlap", "sentence": "Sentence encoder", "reranked": "Reranker"}
    groups = {"calibration": "Calibration", "regression": "Original cases", "challenge": "Near misses"}
    print('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 760" width="1180" height="760" '
          'font-family="Liberation Sans, Arial, sans-serif" role="img">')
    print('<title>Wrong answers as a fraction of all returns by coverage</title>')
    print('<rect width="1180" height="760" fill="#ffffff"/>')
    label(35, 42, "How often was the retrieved memory wrong?", 29, 700)
    label(35, 74, "Horizontal axis shows the share of questions answered. Vertical axis shows the error rate among answers.", 18)
    label(35, 101, "The green band marks the 10% risk limit. Each dot is one attainable cutoff. Lower area is better.", 17, color="#186449")
    for s in read("risk-summary.csv"):
        group, arm = s["collection"], s["method"]
        col, row = list(groups).index(group), list(methods).index(arm)
        x, y, w, h = 213 + col * 322, 169 + row * 187, 282, 105
        if row == 0:
            label(x + w/2, y-25, f'{groups[group]} · {s["questions"]} questions', 18, 700, "middle")
        if col == 0:
            label(25, y+55, methods[arm], 16, 700)
            for f in [0, .5, 1]:
                label(x-9, y + h*f + 5, f"{1-f:.0%}", 14, anchor="end")
        print(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#f4f6fa"/>')
        print(f'<rect x="{x}" y="{y+.9*h}" width="{w}" height="{.1*h}" fill="#c5eada"/>')
        print(f'<path d="M{x} {y+.5*h}h{w} M{x+.5*w} {y}v{h}" stroke="#d9dfea"/>')
        print(f'<path d="M{x} {y+.9*h}h{w}" stroke="#287e5d" stroke-dasharray="4 3"/>')
        path = ""
        for p in points:
            if p["method"] != arm or p["collection"] != group or not p["risk"]:
                continue
            px = x + float(p["coverage"]) * w
            py = y + (1 - float(p["risk"])) * h
            path += (f"M{x} " if not path else "V") + f"{py:.2f}H{px:.2f}"
            print(f'<circle cx="{px:.2f}" cy="{py:.2f}" r="2.6" fill="#254d91"/>')
        print(f'<path d="{path}" fill="none" stroke="#254d91" stroke-width="1.6"/>')
        for f, anchor in [(0,"start"),(.5,"middle"),(1,"end")]:
            label(x + w*f, y+h+19, f"{f:.0%}", 14, anchor=anchor)
        summary = (f'AURC {float(s["full_aurc"]):.3f}' if s["full_aurc"] else
                   f'Partial area {float(s["attained_area"]):.3f} at {int(s["max_returned"])/int(s["questions"]):.1%}')
        label(x + w/2, y+h+44, summary, 16, 700, "middle")
    label(35, 737, "Each collection has equal numbers of answerable and empty questions. Risk is undefined when no answers are returned.", 16)
    print('</svg>')
