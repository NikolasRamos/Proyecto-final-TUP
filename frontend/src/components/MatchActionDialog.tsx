import { type ReactNode, useEffect, useId, useRef } from "react";

export default function MatchActionDialog({
  title,
  description,
  onCancel,
  children,
}: {
  title: string;
  description: ReactNode;
  onCancel: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="match-result-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h3 id={titleId}>{title}</h3>
      <p id={descriptionId}>{description}</p>
      {children}
    </dialog>
  );
}
