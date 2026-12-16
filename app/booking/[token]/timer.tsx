"use client";

import { useEffect, useState } from "react";

export default function Timer({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setLeft(Math.max(0, Math.round((Date.parse(until) - Date.now()) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [until]);

  if (left === null) return null;
  if (left === 0)
    return (
      <p className="hold">
        Your hold has ended and the space was released. <a href="/book">Book again</a>
      </p>
    );
  return (
    <p className="hold">
      Your space is held for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </p>
  );
}
