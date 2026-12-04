#!/usr/bin/env python3
"""Generate the CV import test fixtures.

Fixtures are synthetic (fictional person, no real personal data) and are
committed next to this script. Re-run to regenerate:

    python3 tests/fixtures/cv/generate_fixtures.py

Requires: reportlab, Pillow. PDFs are produced with reportlab; the "scanned" PDF
contains only a raster image of text (no text layer) so it exercises the
OCR_REQUIRED path. DOCX files are assembled directly as OOXML zip packages so no
Word installation is needed.
"""
import io
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

OUT = Path(__file__).parent

PAGE1 = [
    ("Helvetica-Bold", 18, "Jane Q. Example"),
    ("Helvetica", 10, "jane.example@example.test | +00 000 000 000 | Testville"),
    ("Helvetica-Bold", 13, "Professional Summary"),
    ("Helvetica", 11, "Research engineer with eight years of experience in data platforms."),
    ("Helvetica-Bold", 13, "Experience"),
    ("Helvetica-Bold", 11, "Senior Engineer, Acme Research (2019 - 2024)"),
    ("Helvetica", 11, "Led a team of five engineers building ingestion pipelines."),
    ("Helvetica", 11, "Reduced batch latency by forty percent."),
]
PAGE2 = [
    ("Helvetica-Bold", 13, "Education"),
    ("Helvetica", 11, "MSc Computer Science, Example University (2014 - 2016)"),
    ("Helvetica-Bold", 13, "Skills"),
    ("Helvetica", 11, "Python, SQL, PostgreSQL, TypeScript, Distributed Systems"),
    ("Helvetica-Bold", 13, "Publications"),
    ("Helvetica", 11, "Example, J. (2021). Scalable ingestion. Journal of Testing."),
]


def write_pages(c, pages):
    for lines in pages:
        y = 800
        for font, size, text in lines:
            c.setFont(font, size)
            c.drawString(56, y, text)
            y -= size + 12
        c.showPage()


def text_pdf(name, pages, encryption=None):
    c = canvas.Canvas(str(OUT / name), pagesize=A4, pageCompression=0, encrypt=encryption)
    c.setTitle("Fixture CV")
    write_pages(c, pages)
    c.save()


def scanned_pdf(name):
    """A PDF whose pages are images of text only (no extractable text layer)."""
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 28)
    except OSError:
        font = ImageFont.load_default()
    c = canvas.Canvas(str(OUT / name), pagesize=A4)
    for lines in (PAGE1, PAGE2):
        img = Image.new("RGB", (1240, 1754), "white")
        d = ImageDraw.Draw(img)
        y = 120
        for _font, _size, text in lines:
            d.text((100, y), text, fill="black", font=font)
            y += 60
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        buf.seek(0)
        c.drawImage(ImageReader(buf), 0, 0, width=A4[0], height=A4[1])
        c.showPage()
    c.save()


def empty_pdf(name):
    """A valid PDF with two blank pages (no text, no images)."""
    c = canvas.Canvas(str(OUT / name), pagesize=A4)
    c.showPage()
    c.showPage()
    c.save()


# --- DOCX --------------------------------------------------------------------

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
CT = "http://schemas.openxmlformats.org/package/2006/content-types"
XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

CONTENT_TYPES = (
    XML_DECL
    + f'<Types xmlns="{CT}">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + "</Types>"
)

ROOT_RELS = (
    XML_DECL
    + f'<Relationships xmlns="{PKG}">'
    + f'<Relationship Id="rId1" Type="{OFFICE}/officeDocument" Target="word/document.xml"/>'
    + "</Relationships>"
)

DOC_RELS = (
    XML_DECL
    + f'<Relationships xmlns="{PKG}">'
    + f'<Relationship Id="rId1" Type="{OFFICE}/styles" Target="styles.xml"/>'
    + "</Relationships>"
)

STYLES = (
    XML_DECL
    + f'<w:styles xmlns:w="{W}">'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/></w:style>'
    + "</w:styles>"
)


def p(text, style=None):
    ppr = f'<w:pPr><w:pStyle w:val="{style}"/></w:pPr>' if style else ""
    return f"<w:p>{ppr}<w:r><w:t>{text}</w:t></w:r></w:p>"


def table(rows):
    out = ["<w:tbl>"]
    for row in rows:
        out.append("<w:tr>")
        for cell in row:
            out.append(f"<w:tc>{p(cell)}</w:tc>")
        out.append("</w:tr>")
    out.append("</w:tbl>")
    return "".join(out)


def docx(name, body):
    document = XML_DECL + f'<w:document xmlns:w="{W}"><w:body>{body}</w:body></w:document>'
    with zipfile.ZipFile(OUT / name, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES)
        z.writestr("_rels/.rels", ROOT_RELS)
        z.writestr("word/document.xml", document)
        z.writestr("word/_rels/document.xml.rels", DOC_RELS)
        z.writestr("word/styles.xml", STYLES)


def main():
    text_pdf("multipage.pdf", [PAGE1, PAGE2])
    text_pdf(
        "encrypted.pdf",
        [PAGE1],
        encryption=StandardEncryption("user-pass-fixture", "owner-pass-fixture", canPrint=0),
    )
    scanned_pdf("scanned.pdf")
    empty_pdf("empty.pdf")

    docx(
        "cv.docx",
        p("Jane Q. Example", "Heading1")
        + p("Professional Summary", "Heading2")
        + p("Research engineer with eight years of experience in data platforms.")
        + p("Experience", "Heading2")
        + p("Senior Engineer, Acme Research (2019 - 2024)")
        + p("Led a team of five engineers building ingestion pipelines.")
        + p("Skills", "Heading2")
        + table(
            [
                ["Category", "Technologies"],
                ["Languages", "Python, TypeScript"],
                ["Data", "PostgreSQL, Kafka"],
            ]
        )
        + p("Education", "Heading2")
        + p("MSc Computer Science, Example University"),
    )
    docx("empty.docx", p(""))
    print("fixtures written to", OUT)


if __name__ == "__main__":
    main()

