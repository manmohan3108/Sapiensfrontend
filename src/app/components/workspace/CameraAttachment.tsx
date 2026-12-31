import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../ui/dialog';
import { startCamera } from './cameraCapture';

function CameraPreview({ attach, close }: { attach: (file: File) => void; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<File>();
  const [error, setError] = useState('');
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    const player = video.current;
    if (!player || photo || error) return;
    return startCamera(player, setError);
  }, [photo, error]);

  function capture() {
    const source = video.current;
    const frame = canvas.current;
    if (!source || !frame) return;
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

  const button = 'min-h-11 rounded-lg px-3 font-semibold focus-visible:outline-2 disabled:opacity-50';
  return <>
    <DialogTitle>{photo ? 'Review photo' : 'Take a photo'}</DialogTitle>
    <DialogDescription className="text-sp-muted">
      Review the photo before attaching it. It stays on this device until you upload it.
    </DialogDescription>
    {error ? <p role="alert" className="text-sp-danger">{error}</p> : !photo && <>
      <video ref={video} muted playsInline onCanPlay={() => setReady(true)}
        aria-label="Camera preview" className="max-h-[52dvh] w-full rounded-lg object-contain" />
      {!ready && <p role="status">Opening camera…</p>}
    </>}
    <canvas ref={canvas} aria-label="Captured photo" className={photo ? 'max-h-[52dvh] w-full rounded-lg object-contain' : 'hidden'} />
    <div className="flex flex-wrap justify-end gap-2">
      <button type="button" className={button} onClick={close}>Cancel</button>
      {photo && <button type="button" className={button} onClick={() => setPhoto(undefined)}>Retake</button>}
      <button type="button" className={`${button} bg-sp-action text-sp-on-action`}
        disabled={capturing || (!error && !photo && !ready)}
        onClick={() => {
          if (photo) { attach(photo); close(); }
          else if (error) { setReady(false); setError(''); }
          else capture();
        }}>{photo ? 'Use photo' : error ? 'Try again' : 'Take photo'}</button>
    </div>
  </>;
}

export function CameraAttachment({ attach, disabled, className }: {
  attach: (file: File) => void; disabled: boolean; className: string;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  return <Dialog open={open && !disabled} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <button type="button" disabled={disabled} className={`${className} inline-flex items-center gap-2`}>
        <Camera aria-hidden="true" size={18} />Camera
      </button>
    </DialogTrigger>
    <DialogContent className="product-surface science-product-theme product-dialog grid-cols-1 max-h-[92dvh] w-[94vw] gap-3 overflow-y-auto border-sp-line bg-sp-panel p-4 text-sp-ink"
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
      {open && !disabled && <CameraPreview attach={attach} close={() => setOpen(false)} />}
    </DialogContent>
  </Dialog>;
}
