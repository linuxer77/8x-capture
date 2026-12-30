"use client";

import Image from "next/image";
import { useState } from "react";
import styles from "./hero.module.css";

/** The same moment in the recording and in the file that was shared. */
export function Compare() {
  const [at, setAt] = useState(56);
  const size = { width: 1600, height: 900, unoptimized: true, className: "absolute inset-0 size-full" };
  return (
    <figure className="mt-11">
      <div className={styles.split} style={{ "--at": `${at}%` } as React.CSSProperties}>
        <Image src="/demo/before.webp" alt="A customer list with everyone’s email and an API key" {...size} />
        <Image
          src="/demo/after.webp"
          alt="The same list with the emails blurred and the key covered"
          {...size}
          className={`${size.className} ${styles.after}`}
        />
        <span className={styles.beam} />
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={at}
          onChange={(event) => setAt(Number(event.target.value))}
          aria-label="Compare your recording with the shared copy"
          aria-valuetext={`${Math.round(at)}% your recording`}
        />
      </div>
      <figcaption className="mt-3.5 flex justify-between gap-5 text-text-2">
        <span>On your computer</span>
        <span>In the shared copy</span>
      </figcaption>
    </figure>
  );
}
