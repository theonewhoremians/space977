import { useRef, type ReactNode } from "react";

async function previewBlob(file: File): Promise<Blob> {
  if (file.size < 256 * 1024 || typeof createImageBitmap !== "function") return file;
  const image = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
    if (ratio === 1) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const resized = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.93));
    return resized && resized.size < file.size ? resized : file;
  } finally {
    image.close();
  }
}

export function ImageUpload({ src, label, onChange, className = "", imageClassName = "", children }: {
  src?: string | null;
  label: string;
  onChange: (src: string) => void;
  className?: string;
  imageClassName?: string;
  children?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  async function readImage(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") onChange(reader.result);
    };
    reader.readAsDataURL(await previewBlob(file).catch(() => file));
  }

  return <>
    <button className={`image-upload ${className}`} type="button" aria-label={`${src ? "Change" : "Upload"} ${label}`} onClick={(event) => {
      event.stopPropagation();
      inputRef.current?.click();
    }}>
      {src ? <img className={`image-upload-image ${imageClassName}`} src={src} alt={label} draggable={false} /> : <span className="image-upload-placeholder">Upload Image</span>}
      {children}
    </button>
    <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={readImage} hidden />
  </>;
}
