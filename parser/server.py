from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import base64, json, io, zipfile
from pypdf import PdfReader
from docx import Document

def parse(filename, original):
    data = io.BytesIO(base64.b64decode(original, validate=True))
    if filename.lower().endswith(".pdf"):
        reader = PdfReader(data)
        if len(reader.pages) > 200:
            raise ValueError()
        return "\n".join(p.extract_text() or "" for p in reader.pages)
    with zipfile.ZipFile(data) as archive:
        if sum(i.file_size for i in archive.infolist()) > 30000000:
            raise ValueError()
    doc = Document(data)
    return "\n".join([p.text for p in doc.paragraphs] +
                     [" ".join(c.text for c in row.cells) for t in doc.tables for row in t.rows])

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            size = int(self.headers["Content-Length"])
            if self.path != "/parse" or size > 8000000:
                raise ValueError()
            text = parse(**json.loads(self.rfile.read(size))).strip()
            if not text or len(text) > 1000000:
                raise ValueError()
            payload = json.dumps({"text": text}).encode()
        except Exception:
            self.send_error(422)
            return
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.end_headers()
        self.wfile.write(payload)

if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8091), Handler).serve_forever()
