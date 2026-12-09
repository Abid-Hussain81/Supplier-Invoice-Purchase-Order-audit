"use client";

import { useEffect, useRef, useState } from "react";
import type { getDocumentProxy } from "unpdf";

type PdfDocument = Awaited<ReturnType<typeof getDocumentProxy>>;

export function DocumentPreview({ src }: { src: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [pdf, setPdf] = useState<PdfDocument | null>(null);
  const [number, setNumber] = useState(1);
  const [renderedPage, setRenderedPage] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const needsDocument = width > 0 || pdf !== null;

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!needsDocument) return;
    const controller = new AbortController();
    let loaded: PdfDocument | undefined;

    async function load() {
      const [response, parser] = await Promise.all([
        fetch(src, { signal: controller.signal }),
        import("unpdf"),
      ]);
      if (!response.ok) throw new Error("PDF unavailable");
      const next = await parser.getDocumentProxy(new Uint8Array(await response.arrayBuffer()), {
        useWorkerFetch: false,
        maxImageSize: 16_777_216,
      });
      if (controller.signal.aborted) {
        await next.loadingTask.destroy();
        return;
      }
      loaded = next;
      setPdf(next);
    }

    void load().catch(() => {
      if (!controller.signal.aborted) setUnavailable(true);
    });
    return () => {
      controller.abort();
      if (loaded) void loaded.loadingTask.destroy().catch(() => undefined);
    };
  }, [src, needsDocument]);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!pdf || !sheet || width <= 24) return;
    let cancelled = false;
    let cancelRender: (() => void) | undefined;

    async function render(document: PdfDocument, target: HTMLDivElement) {
      const page = await document.getPage(number);
      if (cancelled) return;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const displayWidth = Math.min(width - 24, 720);
      const scale = displayWidth / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale: scale * density });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      canvas.style.width = displayWidth + "px";
      canvas.setAttribute("aria-hidden", "true");
      const task = page.render({ canvas, viewport });
      cancelRender = () => task.cancel();
      await task.promise;
      if (cancelled) return;
      target.replaceChildren(canvas);
      setRenderedPage(number);
      setUnavailable(false);
    }

    void render(pdf, sheet).catch(() => {
      if (!cancelled) setUnavailable(true);
    });
    return () => {
      cancelled = true;
      cancelRender?.();
    };
  }, [pdf, number, width]);

  return (
    <div className="document-preview">
      <div className="pdf-viewport" ref={viewportRef}>
        {unavailable && <p role="status">Preview unavailable. Use Open PDF to read the original.</p>}
        {!unavailable && renderedPage === 0 && <p role="status">Loading PDF preview…</p>}
        <div className="pdf-sheet" ref={sheetRef} hidden={unavailable || renderedPage === 0}
          role="img" aria-label={"Original invoice PDF, page " + renderedPage} />
      </div>
      {pdf && pdf.numPages > 1 && (
        <div className="pdf-pagination">
          <button className="secondary-button" type="button" disabled={number === 1} onClick={() => setNumber(number - 1)}>Previous</button>
          <span aria-live="polite">Page {number} of {pdf.numPages}</span>
          <button className="secondary-button" type="button" disabled={number === pdf.numPages} onClick={() => setNumber(number + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
