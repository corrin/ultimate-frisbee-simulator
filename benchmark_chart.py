"""Stable SVG exports for the Ultimate movement reports."""

from io import StringIO


def save_chart(fig, path):
    svg = StringIO()
    fig.savefig(svg, format="svg", metadata={"Date": None})
    path.write_text(
        "".join(line.rstrip() + "\n" for line in svg.getvalue().splitlines()),
        encoding="utf-8",
        newline="\n",
    )
