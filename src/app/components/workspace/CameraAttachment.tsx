import { useEffect, useRef, useState } from 'react';
import { Camera, SwitchCamera, Check, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';
import { startCamera } from './cameraCapture';

function CameraPreview({ attach, close }: { attach: (file: File) => void; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [device, setDevice] = useState<string>();
  const [nextCamera, setNextCamera] = useState<string>();
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<File>();
  const [error, setError] = useState('');
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    const player = video.current;
    if (!player || photo || error) return;
    setNextCamera(undefined);
    return startCamera(player, setError, device, setNextCamera);
  }, [photo, error, device]);

  function capture() {
    const source = video.current;
    const frame = canvas.current;
    if (!ready || capturing || !source || !frame) return;
    setCapturing(true);
    const failed = () => {
      setCapturing(false);
      setError('Couldn’t capture this photo. Try again.');
    };
    try {
      frame.width = source.videoWidth;
      frame.height = source.videoHeight;
      const context = frame.getContext('2d');
      if (!context) return failed();
      context.drawImage(source, 0, 0);
      frame.toBlob(blob => {
        if (frame !== canvas.current) return;
        if (!frame.width || !frame.height || !blob || blob.type !== 'image/jpeg' || !blob.size) return failed();
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        setPhoto(new File([blob], `Photo-${timestamp}.jpg`, { type: blob.type }));
        setCapturing(false);
        setReady(false);
      }, 'image/jpeg', 0.92);
    } catch {
      failed();
    }
  }

  const button = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50';
  return <>
    <DialogTitle className="pr-8" aria-live="polite">{photo ? 'Review photo' : 'Take a photo'}</DialogTitle>
    <DialogDescription className="text-sp-muted">
      {photo ? 'Use this photo or take another one. You can upload it next.' : 'Your photo stays on this device until you upload it.'}
    </DialogDescription>
    {error ? <p role="alert" className="text-sp-danger">{error}</p> : !photo && <>
      <video key={device} ref={video} muted playsInline onCanPlay={() => setReady(true)}
        aria-label="Camera preview" className="h-[min(48dvh,420px)] w-full rounded-xl bg-black object-contain" />
      {!ready && <p role="status">Opening camera…</p>}
    </>}
    <canvas ref={canvas} aria-label="Captured photo" className={photo ? 'max-h-[48dvh] w-full rounded-xl object-contain' : 'hidden'} />
    {photo ? <div className="grid grid-cols-2 gap-2">
      <button type="button" className={`${button} border border-sp-line`} onClick={() => setPhoto(undefined)}>
        <RotateCcw aria-hidden="true" size={19} />Retake
      </button>
      <button type="button" autoFocus className={`${button} bg-sp-action text-sp-on-action`}
        onClick={() => { attach(photo); close(); }}>
        <Check aria-hidden="true" size={20} />Use photo
      </button>
    </div> : error ? <div className="grid">
      <button type="button" className={`${button} bg-sp-action text-sp-on-action`}
        onClick={() => { setDevice(undefined); setCapturing(false); setReady(false); setError(''); }}>Try again</button>
    </div> : <div className="grid grid-cols-[minmax(0,1fr)_minmax(5rem,auto)_minmax(0,1fr)] items-center gap-1">
      <button type="button" className={`${button} !px-1`} onClick={close}>Cancel</button>
      <button type="button" className={`${button} flex-col !px-1 text-sp-accent`}
        disabled={!ready || capturing} onClick={capture}>
        <span className="grid size-16 place-items-center rounded-full bg-sp-action text-sp-on-action ring-2 ring-sp-accent ring-offset-2 ring-offset-sp-panel">
          <Camera aria-hidden="true" size={30} />
        </span>
        {capturing ? 'Saving…' : 'Take photo'}
      </button>
      {nextCamera && <button type="button" disabled={!ready || capturing} className={`${button} flex-col !px-1`}
        onClick={() => { setReady(false); setDevice(nextCamera); }}>
        <SwitchCamera aria-hidden="true" size={24} />Switch camera
      </button>}
    </div>}
    {(photo || error) && <div className="grid"><button type="button" className={button} onClick={close}>Cancel</button></div>}
  </>;
}

export function CameraAttachment({ attach, disabled, className }: {
  attach: (file: File) => void; disabled: boolean; className: string;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  return <Dialog open={open && !disabled} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <button type="button" disabled={disabled} className={className}>
        <Camera aria-hidden="true" className="shrink-0 text-sp-accent" size={23} />Take a photo
      </button>
    </DialogTrigger>
    <DialogContent className="product-surface science-product-theme product-dialog [&>button:last-child]:size-11 [&>button:last-child]:grid [&>button:last-child]:place-items-center [&>button:last-child]:top-1 [&>button:last-child]:right-1 grid-cols-1 max-h-[92dvh] w-[94vw] gap-3 overflow-y-auto border-sp-line bg-sp-panel p-4 text-sp-ink"
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
      {open && !disabled && <CameraPreview attach={attach} close={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
