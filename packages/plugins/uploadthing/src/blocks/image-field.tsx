import type { OberonImage } from "@oberoncms/core"
import { useOberonImages } from "@oberoncms/core/editor"
import { FieldLabel } from "@puckeditor/core"

import { UploadDropzone } from "../uploadthing/components"

export const ImageField = ({
  value,
  onChange,
}: {
  value: OberonImage | null
  onChange: (value: OberonImage | null) => void
}) => {
  const { images, loading, addImage, error: loadError, retry } = useOberonImages()

  return (
    <>
      {loadError && (
        <div role="alert">
          Could not load Images.{" "}
          <button type="button" onClick={() => retry()}>
            Retry loading Images
          </button>
        </div>
      )}
      <FieldLabel label="Image">
        <select
          value={value?.key ?? ""}
          onChange={(e) => onChange(images?.find((image) => image.key === e.target.value) ?? null)}
        >
          <option value="">{loading ? "Loading Images" : "Select an image"}</option>
          {images?.map(({ key, alt }) => (
            <option key={key} value={key}>
              {alt}
            </option>
          ))}
        </select>
      </FieldLabel>
      <UploadDropzone
        endpoint="singleImageUploader"
        onClientUploadComplete={async (res) => {
          if (!res[0]) {
            return
          }
          const {
            key,
            name,
            size,
            url,
            serverData: { width, height },
          } = res[0]

          try {
            const saved = await addImage({
              key,
              url,
              alt: name,
              size,
              width,
              height,
              updatedAt: new Date(),
              updatedBy: "unknown",
            })
            onChange(saved)
          } catch (error) {
            alert(error instanceof Error ? error.message : "Upload failed")
          }
        }}
        onUploadError={(error: Error) => {
          alert(`ERROR! ${error.message}`)
        }}
      />
    </>
  )
}
