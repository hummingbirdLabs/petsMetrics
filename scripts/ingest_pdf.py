#!/usr/bin/env python3
"""Bulk-ingest PDFs into the Future Vertex knowledge base.

PDF parsing stays outside the Worker: this script extracts page text locally,
creates a document, uploads page batches, then finalizes the document.

Usage:
  pip install -r scripts/requirements-rag.txt
  python scripts/ingest_pdf.py --email editor@vertex.demo --password demo1234 \
      --tenant ten_vertex --journal jr_fq ./papers/*.pdf
"""

import argparse
import sys
from pathlib import Path
from typing import Iterable

import requests

try:
    import pymupdf as fitz
except ImportError:
    try:
        import fitz  # older PyMuPDF releases
    except ImportError:
        print("Missing dependency: pymupdf. Run: pip install -r scripts/requirements-rag.txt")
        sys.exit(1)


def login(base_url: str, email: str, password: str) -> requests.Session:
    session = requests.Session()
    response = session.post(
        f"{base_url}/api/auth/login",
        json={"email": email, "password": password},
        timeout=30,
    )
    if response.status_code != 200:
        raise RuntimeError(f"login failed ({response.status_code}): {response.text[:300]}")
    return session


def create_document(
    session: requests.Session,
    base_url: str,
    tenant: str,
    journal: str | None,
    title: str,
    source_uri: str,
    version: str | None,
) -> str:
    response = session.post(
        f"{base_url}/api/rag/documents",
        json={
            "tenantId": tenant,
            "journalId": journal,
            "title": title,
            "sourceType": "pdf",
            "sourceUri": source_uri,
            "version": version,
        },
        timeout=60,
    )
    if response.status_code != 201:
        raise RuntimeError(f"create document failed ({response.status_code}): {response.text[:300]}")
    return response.json()["id"]


def upload_text(session: requests.Session, base_url: str, tenant: str, document_id: str, text: str) -> dict:
    response = session.post(
        f"{base_url}/api/rag/documents/{document_id}/chunks",
        json={"tenantId": tenant, "text": text},
        timeout=180,
    )
    if response.status_code != 200:
        raise RuntimeError(f"chunk upload failed ({response.status_code}): {response.text[:300]}")
    return response.json()


def finalize(session: requests.Session, base_url: str, tenant: str, document_id: str) -> None:
    response = session.post(
        f"{base_url}/api/rag/documents/{document_id}/finalize",
        json={"tenantId": tenant},
        timeout=60,
    )
    if response.status_code != 200:
        raise RuntimeError(f"finalize failed ({response.status_code}): {response.text[:300]}")


def page_batches(pdf_path: Path, batch_pages: int) -> Iterable[str]:
    document = fitz.open(pdf_path)
    batch: list[str] = []

    for page_number, page in enumerate(document, start=1):
        text = page.get_text("text").strip()
        if not text:
            continue
        batch.append(f"[[PAGE:{page_number}]]\n{text}")
        if len(batch) >= batch_pages:
            yield "\n\n".join(batch)
            batch = []

    if batch:
        yield "\n\n".join(batch)


def ingest_file(
    session: requests.Session,
    base_url: str,
    tenant: str,
    journal: str | None,
    path: Path,
    title: str | None,
    version: str | None,
    batch_pages: int,
) -> None:
    document_title = title or path.stem
    document_id = create_document(
        session, base_url, tenant, journal, document_title, str(path.resolve()), version
    )
    print(f"[create] {path.name} -> {document_id}")

    inserted = 0
    embedded = False
    for batch in page_batches(path, batch_pages):
        result = upload_text(session, base_url, tenant, document_id, batch)
        inserted += int(result.get("inserted", 0))
        embedded = embedded or bool(result.get("embedded"))
        print(f"[batch] {path.name}: +{result.get('inserted', 0)} chunks")

    if inserted == 0:
        raise RuntimeError(f"no extractable text in {path.name}")

    finalize(session, base_url, tenant, document_id)
    print(f"[done] {path.name}: {inserted} chunks, embedded={embedded}, document={document_id}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest PDFs into the Future Vertex RAG knowledge base")
    parser.add_argument("files", nargs="+", help="PDF files")
    parser.add_argument("--base-url", default="http://127.0.0.1:8787")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--tenant", required=True)
    parser.add_argument("--journal", default=None)
    parser.add_argument("--title", default=None)
    parser.add_argument("--version", default=None)
    parser.add_argument("--batch-pages", type=int, default=10)
    args = parser.parse_args()

    session = login(args.base_url.rstrip("/"), args.email, args.password)
    base_url = args.base_url.rstrip("/")

    for file_name in args.files:
        path = Path(file_name)
        if not path.exists():
            print(f"[skip] missing file: {path}")
            continue
        try:
            ingest_file(
                session,
                base_url,
                args.tenant,
                args.journal,
                path,
                args.title,
                args.version,
                max(1, args.batch_pages),
            )
        except Exception as error:  # noqa: BLE001 - CLI reports and continues
            print(f"[error] {path.name}: {error}")


if __name__ == "__main__":
    main()
