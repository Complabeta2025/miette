"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, RefreshCw, X } from "lucide-react";
import { CAMERA_PROBLEM_TEXT, cameraConstraints, classifyCameraError, fitWithin, photoFileName, type CameraProblem } from "@/lib/client/camera-core";
import { compressImage } from "@/lib/client/image";
import { cn } from "@/lib/utils";

type Step = "explain" | "starting" | "live" | "preview" | "problem";
type Facing = "environment" | "user";

/** Coupe toutes les pistes du flux : indispensable pour éteindre le voyant de la caméra */
function stopStream(s: MediaStream | null) {
  s?.getTracks().forEach((t) => t.stop());
}

/**
 * Prise de photo dans le navigateur.
 *  - La caméra ne s'ouvre qu'après un clic sur « Autoriser la caméra » (le navigateur affiche alors
 *    sa propre demande d'autorisation) ; jamais automatiquement.
 *  - Le flux est coupé dès la fermeture, le passage en arrière-plan ou la fermeture de la page.
 *  - La photo est ré-encodée (canvas) : métadonnées et position GPS sont supprimées.
 *  - Repli : choisir une image dans la galerie si la caméra est refusée ou indisponible.
 */
function CameraDialog({ onClose, onPhoto }: { onClose: () => void; onPhoto: (f: File) => void }) {
  const [step, setStep] = useState<Step>("explain");
  const [problem, setProblem] = useState<CameraProblem>("other");
  const [facing, setFacing] = useState<Facing>("environment");
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  const stop = useCallback(() => {
    stopStream(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const fail = useCallback((p: CameraProblem) => {
    stop();
    setProblem(p);
    setStep("problem");
  }, [stop]);

  const start = useCallback(
    async (f: Facing) => {
      stop();
      if (typeof window !== "undefined" && !window.isSecureContext) return fail("insecure");
      if (!navigator.mediaDevices?.getUserMedia) return fail("unsupported");
      setStep("starting");
      try {
        const s = await navigator.mediaDevices.getUserMedia(cameraConstraints(f));
        stream.current = s;
        setFacing(f);
        setStep("live");
      } catch (e) {
        fail(classifyCameraError(e));
      }
    },
    [stop, fail],
  );

  // Branche le flux sur la vidéo une fois celle-ci affichée
  useEffect(() => {
    if (step === "live" && video.current && stream.current) {
      video.current.srcObject = stream.current;
      void video.current.play().catch(() => {});
    }
  }, [step]);

  // Coupure de sécurité : fermeture, arrière-plan, départ de la page
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden") {
        stop();
        setStep((s) => (s === "live" || s === "starting" ? "explain" : s));
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [stop]);

  // Fenêtre modale : Échap pour fermer, focus piégé, défilement de la page bloqué
  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !dialog.current) return;
      const f = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), input, [href]")].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    if (!shot) return;
    const url = shot.url;
    return () => URL.revokeObjectURL(url);
  }, [shot]);

  async function capture() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const { width, height } = fitWithin(v.videoWidth, v.videoHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fail("other");
    ctx.drawImage(v, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob) return fail("other");
    stop(); // la caméra s'éteint dès que la photo est prise
    const file = new File([blob], photoFileName(), { type: "image/jpeg" });
    setShot({ file, url: URL.createObjectURL(file) });
    setStep("preview");
  }

  async function fromGallery(file: File | undefined) {
    if (!file) return;
    stop();
    const clean = await compressImage(file); // ré-encodage : métadonnées supprimées
    onPhoto(clean);
    onClose();
  }

  const text = CAMERA_PROBLEM_TEXT[problem];
  const btn = "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold transition-transform duration-300 active:scale-[0.97]";

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label="Prendre une photo" className="fixed inset-0 z-[2000] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <p className="text-sm font-semibold">Prendre une photo</p>
        <button type="button" onClick={onClose} aria-label="Fermer" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        {step === "explain" && (
          <div className="mx-auto max-w-sm px-8 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/10">
              <Camera className="h-7 w-7" aria-hidden />
            </span>
            <h2 className="mt-6 text-xl font-semibold">Autoriser l’accès à la caméra</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              La caméra sert uniquement à prendre cette photo. Elle s’éteint dès que vous avez terminé, la photo n’est envoyée qu’après votre accord, et sa position GPS est supprimée.
            </p>
            <p className="mt-2 text-xs text-white/50">Votre navigateur va vous demander la permission.</p>
            <div className="mt-7 flex flex-col gap-3">
              <button type="button" onClick={() => start(facing)} className={cn(btn, "bg-white text-black")}>
                Autoriser la caméra
              </button>
              <button type="button" onClick={() => gallery.current?.click()} className={cn(btn, "bg-white/10 text-white")}>
                <ImagePlus className="h-4 w-4" aria-hidden /> Choisir dans la galerie
              </button>
            </div>
          </div>
        )}

        {step === "starting" && <p className="text-sm text-white/70" role="status">Ouverture de la caméra…</p>}

        {step === "live" && (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video ref={video} playsInline muted autoPlay aria-label="Aperçu de la caméra" className={cn("max-h-full max-w-full object-contain", facing === "user" && "-scale-x-100")} />
        )}

        {step === "preview" && shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.url} alt="Photo prise" className="max-h-full max-w-full object-contain" />
        )}

        {step === "problem" && (
          <div className="mx-auto max-w-sm px-8 text-center" role="alert">
            <h2 className="text-xl font-semibold">{text.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/70">{text.help}</p>
            <div className="mt-7 flex flex-col gap-3">
              <button type="button" onClick={() => gallery.current?.click()} className={cn(btn, "bg-white text-black")}>
                <ImagePlus className="h-4 w-4" aria-hidden /> Choisir dans la galerie
              </button>
              {problem !== "insecure" && problem !== "unsupported" && (
                <button type="button" onClick={() => start(facing)} className={cn(btn, "bg-white/10 text-white")}>
                  Réessayer
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-6 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
        {step === "live" && (
          <>
            <button type="button" onClick={() => start(facing === "environment" ? "user" : "environment")} aria-label="Changer de caméra" className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
              <RefreshCw className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" onClick={capture} aria-label="Prendre la photo" className="flex h-[72px] w-[72px] items-center justify-center rounded-full border-4 border-white">
              <span className="h-14 w-14 rounded-full bg-white transition-transform active:scale-90" />
            </button>
            <span className="w-12" aria-hidden />
          </>
        )}
        {step === "preview" && shot && (
          <>
            <button type="button" onClick={() => { setShot(null); void start(facing); }} className={cn(btn, "bg-white/10 text-white")}>
              Reprendre
            </button>
            <button type="button" onClick={() => { onPhoto(shot.file); onClose(); }} className={cn(btn, "bg-white text-black")}>
              Utiliser cette photo
            </button>
          </>
        )}
      </div>
      <input ref={gallery} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choisir une photo dans la galerie" onChange={(e) => void fromGallery(e.target.files?.[0])} />
    </div>
  );
}

/** Champ photo : deux choix visibles (caméra ou galerie), miniature et suppression */
export function PhotoField({ value, onChange, className }: { value: File | null; onChange: (f: File | null) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [thumb, setThumb] = useState<string | null>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!value) return setThumb(null);
    const url = URL.createObjectURL(value);
    setThumb(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  async function fromGallery(file: File | undefined) {
    if (!file) return;
    onChange(await compressImage(file)); // ré-encodage : métadonnées et GPS supprimés
    if (gallery.current) gallery.current.value = "";
  }

  const pill = "flex h-12 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-soft transition-colors hover:border-ink hover:text-ink";

  return (
    <div className={className}>
      {value && thumb ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-2 pr-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumb} alt="Photo jointe" className="h-14 w-14 rounded-xl object-cover" />
          <p className="flex-1 text-xs text-soft">Photo jointe</p>
          <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-ink underline underline-offset-4">
            Reprendre
          </button>
          <button type="button" onClick={() => gallery.current?.click()} className="text-xs font-semibold text-ink underline underline-offset-4">
            Galerie
          </button>
          <button type="button" onClick={() => onChange(null)} className="text-xs font-medium text-mute hover:text-ink" aria-label="Retirer la photo">
            Retirer
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-[1.4fr_1fr] gap-2">
          <button type="button" onClick={() => setOpen(true)} className={pill}>
            <Camera className="h-4 w-4" aria-hidden /> Prendre une photo
          </button>
          <button type="button" onClick={() => gallery.current?.click()} className={pill}>
            <ImagePlus className="h-4 w-4" aria-hidden /> Galerie
          </button>
        </div>
      )}
      {!value && <p className="mt-1.5 text-center text-[11px] text-mute">Facultatif · JPEG, PNG ou WebP</p>}
      <input
        ref={gallery}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choisir une photo depuis la galerie"
        onChange={(e) => void fromGallery(e.target.files?.[0])}
      />
      {open && <CameraDialog onClose={() => setOpen(false)} onPhoto={(f) => onChange(f)} />}
    </div>
  );
}
