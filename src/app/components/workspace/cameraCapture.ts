// A permission prompt can outlive the dialog that requested the stream.
export function startCamera(player: HTMLVideoElement, setError: (message: string) => void,
  deviceId?: string, onNextCamera?: (id: string | undefined) => void) {
  let cancelled = false;
  let stream: MediaStream | undefined;
  function stop() {
    stream?.getTracks().forEach(track => track.stop());
  }
  async function start(target: HTMLVideoElement) {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Camera access is unavailable in this browser. Try another browser or choose a file.');
        return;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
          width: { ideal: 2560 }, height: { ideal: 1920 } },
      });
      if (cancelled) return stop();
      stream.getVideoTracks()[0].onended = () => {
        if (!cancelled) setError('The camera disconnected. Reconnect it and try again.');
      };
      target.srcObject = stream;
      await target.play();
      if (cancelled || !onNextCamera || !navigator.mediaDevices.enumerateDevices) return;
      const current = stream.getVideoTracks()[0].getSettings?.().deviceId;
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const cameras = devices.filter(item => item.kind === 'videoinput' && item.deviceId);
      const index = cameras.findIndex(item => item.deviceId === current);
      if (!cancelled && cameras.length > 1) {
        const next = index < 0 ? cameras.find(item => item.deviceId !== deviceId) : cameras[(index + 1) % cameras.length];
        onNextCamera(next?.deviceId);
      }
    } catch (failure) {
      if (cancelled) return;
      setError(failure instanceof DOMException && failure.name === 'NotAllowedError'
        ? 'Allow camera access in your browser settings, then try again.'
        : 'Couldn’t open the camera. Check that it’s connected and available.');
    }
  }
  void start(player);
  return () => {
    cancelled = true;
    stop();
    player.srcObject = null;
  };
}
