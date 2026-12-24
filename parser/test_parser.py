import base64
import io
import unittest
from docx import Document
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
from server import parse


class ParserTest(unittest.TestCase):
    def test_table(self):
        doc = Document()
        doc.add_paragraph("振动筛")
        doc.add_table(rows=1, cols=1).cell(0, 0).text = "HS-1860"
        buf = io.BytesIO()
        doc.save(buf)
        self.assertEqual(parse("spec.docx", base64.b64encode(buf.getvalue())), "振动筛\nHS-1860")

    def test_pdf(self):
        pdf = PdfWriter()
        page = pdf.add_blank_page(width=480, height=360)
        font = DictionaryObject({NameObject("/Type"): NameObject("/Font"),
                                 NameObject("/Subtype"): NameObject("/Type1"),
                                 NameObject("/BaseFont"): NameObject("/Helvetica")})
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})})
        content = DecodedStreamObject()
        content.set_data(b"BT /F1 12 Tf 15 40 Td (HJ-600) Tj ET")
        page[NameObject("/Contents")] = content
        buf = io.BytesIO()
        pdf.write(buf)
        self.assertIn("HJ-600", parse("spec.pdf", base64.b64encode(buf.getvalue())))

    def test_invalid(self):
        with self.assertRaises(ValueError):
            parse("broken.pdf", "###")
