"use client";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/site/icon";
import { useT } from "@/components/site/lang";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type Insert = {
  picture: HTMLCanvasElement | null;
  error: string | null;
  pick: (camera?: boolean) => void;
  setPicture: (c: HTMLCanvasElement | null) => void;
};
const Ctx = createContext<Insert | null>(null);
export const useInsert = () => useContext(Ctx)!;

const EDGE = 1600;

/** Decodes any image the browser understands, upright and at a working size. */
async function decode(file: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

/** Accepts pictures from anywhere on the site: file picker, camera, paste, or drop. */
export function InsertProvider({ children }: { children: React.ReactNode }) {
  const t = useT(), router = useRouter(), files = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null);
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null), [over, setOver] = useState(false);

  const take = useCallback(async (file: Blob | null | undefined) => {
    if (!file) return;
    setError(null);
    try {
      if (file.size > 40_000_000) throw new Error("size");
      const c = await decode(file);
      if (Math.min(c.width, c.height) < 64) setError("This image is too small. Use one at least 64 pixels on each side.");
      else if (Math.max(c.width, c.height) / Math.min(c.width, c.height) > 6) setError("This image is too long and thin. Crop it on your device, then insert it again.");
      else setPicture(c);
    } catch (e) {
      setError(e instanceof Error && e.message === "size" ? "This file is larger than 40 MB. Use a smaller one." : "This browser cannot open that file. Use a JPEG, PNG or WebP image.");
    }
    router.push("/new");
  }, [router]);

  useEffect(() => {
    let depth = 0;
    const hasFile = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
    const enter = (e: DragEvent) => { if (hasFile(e)) { depth++; setOver(true); } };
    const leave = (e: DragEvent) => { if (hasFile(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const move = (e: DragEvent) => { if (hasFile(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!hasFile(e)) return; e.preventDefault(); depth = 0; setOver(false); take(e.dataTransfer?.files[0]); };
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); take(f); } };
    addEventListener("dragenter", enter); addEventListener("dragleave", leave); addEventListener("dragover", move); addEventListener("drop", drop); addEventListener("paste", paste);
    return () => { removeEventListener("dragenter", enter); removeEventListener("dragleave", leave); removeEventListener("dragover", move); removeEventListener("drop", drop); removeEventListener("paste", paste); };
  }, [take]);

  const pick = useCallback((cam?: boolean) => (cam ? camera : files).current?.click(), []);
  const value = useMemo(() => ({ picture, error, pick, setPicture }), [picture, error, pick]);
  const onChange = (e: React.ChangeEvent<HTMLInputElement>) => { take(e.target.files?.[0]); e.target.value = ""; };
  return (
    <Ctx value={value}>
      {children}
      <input ref={files} type="file" accept="image/*" hidden onChange={onChange} aria-label={t("Choose an image")} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onChange} aria-label={t("Take a photo")} />
      {over && <div className="drop"><Icon name="upload" size={40} /><p className="large">{t("Drop it to draw it")}</p></div>}
    </Ctx>
  );
}
