"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { codeFrom } from "@/lib/chat";
import { usePop } from "../pop";

/** Reads a ticket's QR code with this device's camera. Nothing is recorded or sent anywhere. */
export default function Scan() {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");
  const pop = usePop();
  const router = useRouter();

  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    (async () => {
      try {
        const { default: read } = await import("jsqr"); // only downloaded when someone scans
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const view = video.current!;
        view.srcObject = stream;
        await view.play();
        const canvas = document.createElement("canvas");
        const pen = canvas.getContext("2d", { willReadFrequently: true })!;
        while (!stopped) {
          await new Promise((r) => setTimeout(r, 120));
          if (stopped || !view.videoWidth) continue;
          const scale = Math.min(1, 640 / view.videoWidth);
          canvas.width = view.videoWidth * scale;
          canvas.height = view.videoHeight * scale;
          pen.drawImage(view, 0, 0, canvas.width, canvas.height);
          const found = read(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (!found) continue;
          const code = codeFrom(found.data);
          if (!code) { setNote("That is not a Wekabag ticket."); continue; }
          setOn(false);
          if (!pop.open(`/staff/b/${code}`, null)) router.push(`/staff/b/${code}`);
          return;
        }
      } catch {
        if (stopped) return;
        setNote("The camera could not be opened. Allow it for this site in your browser, or type the code below.");
        setOn(false);
      }
    })();
    return () => { stopped = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps -- one camera per start

  return (
    <div className="card scan">
      <h2>Scan the customer&apos;s QR code</h2>
      {on && <video ref={video} muted playsInline aria-label="Camera view" />}
      <p className={note ? "error" : "muted"} role="status">{note || (on ? "Hold the code inside the frame." : "Uses this device's camera. Nothing is recorded.")}</p>
      <button type="button" className={on ? "secondary" : "primary"} onClick={() => { setNote(""); setOn(!on); }}>{on ? "Stop camera" : "Start camera"}</button>
    </div>
  );
}
