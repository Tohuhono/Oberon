import type { OberonImage } from "@oberoncms/core"
import { useOberonImages } from "@oberoncms/core/editor"
import { FieldLabel } from "@puckeditor/core"
import { useCallback, useState } from "react"
import { useDropzone } from "react-dropzone"
export const ImageField = ({
  onChange,
}: {
  value: OberonImage | null
  onChange: (value: OberonImage | null) => void
}) => {
  const { images, loading, addImage, error: loadError, retry } = useOberonImages()

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      if (acceptedFiles.length && acceptedFiles[0]) {
        const file = acceptedFiles[0]

        const formData = new FormData()
        formData.append("image", file)

        try {
          const response = await fetch("/cms/api/flydrive", {
            method: "POST",
            body: formData,
          })

          if (response.ok) {
            const { key, alt, size, url, width, height } = await response.json()

            const saved = await addImage({
              key,
              url,
              alt,
              size,
              width,
              height,
              updatedAt: new Date(),
              updatedBy: "unknown",
            })

            onChange(saved)
          } else {
            throw new Error("Failed to upload image")
          }
        } catch (error) {
          if (error instanceof Error) {
            alert(`ERROR! ${error.message}`)
          } else {
            alert("An unknown error occurred")
            console.error(error)
          }
        }
      }
    },
    [onChange, addImage],
  )
  const { getRootProps, getInputProps } = useDropzone({
    onDrop,
    accept: {
      "image/jpeg": [],
      "image/png": [],
      "image/webp": [],
      "image/heic": [],
      "image/jfif": [],
    },
    multiple: false,
  })

  const [pickerVisible, setPickerVisible] = useState(false)
  return (
    <div>
      {loadError && (
        <div role="alert">
          Could not load Images.{" "}
          <button type="button" onClick={() => retry()}>
            Retry loading Images
          </button>
        </div>
      )}
      <FieldLabel label="Image" />
      <button
        className="
          inline-flex h-8 w-full items-center justify-center rounded-md
          bg-primary px-2 text-xs font-medium text-nowrap
          text-primary-foreground shadow-sm transition-colors
          hover:bg-primary/90
          focus-visible:ring-1 focus-visible:ring-ring
          focus-visible:outline-none
          disabled:pointer-events-none disabled:opacity-50
        "
        onClick={() => setPickerVisible((visible) => !visible)}
        disabled={loading}
      >
        Toggle Picker
      </button>
      {!pickerVisible && (
        <div {...getRootProps({ className: "mt-2" })}>
          <input {...getInputProps({ disabled: loading })} />
          <div
            className="
              rounded-lg border-2 border-dashed border-muted
              bg-primary-foreground p-8 text-center transition duration-300
              ease-in-out
              hover:border-primary
            "
          >
            <span className="flex cursor-pointer flex-col items-center space-y-2">
              <svg
                className="size-16 text-primary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                ></path>
              </svg>
              <span className="text-muted-foreground">Drag and drop your image here</span>
              <span className="text-sm text-muted-foreground">(or click to select)</span>
            </span>
          </div>
        </div>
      )}
      {pickerVisible && (
        <div className="mt-2 h-96 overflow-hidden">
          <div className="grid size-full grid-cols-1 gap-4 overflow-y-auto">
            {images?.map((image) => (
              <div
                aria-label="image"
                className="
                  relative h-48 w-full cursor-pointer overflow-hidden rounded-lg
                  border border-gray-300 bg-white p-4 shadow-md
                "
                key={image.key}
                onClick={() => {
                  onChange(image)
                  setPickerVisible(false)
                }}
              >
                <img src={image.url} alt={image.alt} className="size-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
