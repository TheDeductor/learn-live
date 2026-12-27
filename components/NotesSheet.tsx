"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { notesPicture, type Notes } from "@/lib/notePage";
import styles from "./NotesSheet.module.css";

/** The notes as one picture, ready to send, keep or print. */
export default function NotesSheet({ make, className, onClose }: { make: () => Notes; /** The app's button styles. */ className: { main: string; other: string; text: string }; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const makeRef = useRef(make);
  const [notes] = useState(make);
  const [picture, setPicture] = useState<{ url: string; file: File } | null>(null);
  const [failed, setFailed] = useState(false);
  const { t } = notes;

  useEffect(() => {
    let url = "";
    let gone = false;
    dialogRef.current?.showModal();
    notesPicture(makeRef.current()).then(
      (blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        const name = `${notes.title.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "notes"}.png`;
        setPicture({ url, file: new File([blob], name, { type: "image/png" }) });
      },
      (err) => {
        console.warn("[notes]", err);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [notes]);

  const canShare = Boolean(picture && typeof navigator.canShare === "function" && navigator.canShare({ files: [picture.file] }));

  return (
    <>
      <dialog ref={dialogRef} className={styles.sheet} aria-labelledby="notes-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className={styles.inside}>
          <h2 id="notes-title">{t.notesTitle}</h2>
          <div className={styles.preview} tabIndex={0} role="group" aria-label={t.notesTitle}>
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element -- made on this device, never on a server
              <img src={picture.url} alt={[notes.title, ...notes.sections.flatMap((s) => [s.title, ...s.steps].filter(Boolean)), notes.remember].join(" ")} />
            ) : (
              <p role="status">{failed ? t.notesFailed : `${t.notesMaking}...`}</p>
            )}
          </div>
          <div className={styles.actions}>
            {canShare && (
              <button
                type="button"
                className={className.main}
                onClick={() => {
                  // Closing the share panel without choosing is not an error.
                  void navigator.share({ files: [picture!.file], title: notes.title }).catch(() => {});
                }}
              >
                {t.share}
              </button>
            )}
            {picture && (
              <a className={canShare ? className.other : className.main} href={picture.url} download={picture.file.name}>
                {t.savePicture}
              </a>
            )}
            <button type="button" className={className.other} onClick={() => window.print()}>
              {t.printNotes}
            </button>
            <button type="button" className={className.text} onClick={() => dialogRef.current?.close()}>
              {t.close}
            </button>
          </div>
        </div>
      </dialog>
      {picture &&
        createPortal(
          // eslint-disable-next-line @next/next/no-img-element -- the same picture, on paper only
          <img className={styles.paper} data-paper="" src={picture.url} alt="" />,
          document.body,
        )}
    </>
  );
}
