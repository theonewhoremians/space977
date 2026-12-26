import { useRef, type ReactNode } from "react";

export function ImageUpload({ src, label, onChange, className = "", imageClassName = "", children }: {
  src?: string | null;
  label: string;
  onChange: (file: File) => void;
  className?: string;
  imageClassName?: string;
  children?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  function readImage(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return;
    onChange(file);
  }

  return <>
    <button className={`image-upload ${className}`} type="button" aria-label={`${src ? "Change" : "Upload"} ${label}`} onClick={(event) => {
      event.stopPropagation();
      if ((event.target as Element).closest("[contenteditable=true]")) return;
      inputRef.current?.click();
    }}>
      {src ? <img className={`image-upload-image ${imageClassName}`} src={src} alt={label} draggable={false} /> : <span className="image-upload-placeholder">Upload Image</span>}
      {children}
    </button>
    <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={readImage} hidden />
  </>;
}
