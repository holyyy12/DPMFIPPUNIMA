'use client';

import { FileText, Film, ImagePlus, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { captionOf, type ContentMedia } from '@/lib/content-media';
import { mediaKind, safeMediaUrl } from '@/lib/media-access';
import { MediaActions } from './media-actions';
import { PhotoViewer } from './photo-viewer';

const sizeText = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;

/** A file that is still on this device, shown before it is uploaded. */
function WaitingFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file.type.startsWith('image/')) return;
    const address = URL.createObjectURL(file);
    setUrl(address);
    return () => URL.revokeObjectURL(address);
  }, [file]);
  return (
    <li>
      <span className="r-media-thumb">
        {url ? (
          <img src={url} alt="" />
        ) : file.type.startsWith('video/') ? (
          <Film />
        ) : (
          <FileText />
        )}
      </span>
      <div>
        <b>{file.name}</b>
        <small>{sizeText(file.size)} · diunggah saat disimpan</small>
      </div>
      <button
        type="button"
        className="r-media-remove"
        aria-label={`Batalkan ${file.name}`}
        title="Batalkan file ini"
        onClick={onRemove}
      >
        <X />
      </button>
    </li>
  );
}

export function EditableMedia({
  items,
  onChange,
  files,
  onFilesChange,
  documents = false,
  limit = 8,
  disabled = false,
}: {
  items: ContentMedia[];
  onChange: (items: ContentMedia[]) => void;
  files: File[];
  onFilesChange: (files: File[]) => void;
  documents?: boolean;
  limit?: number;
  disabled?: boolean;
}) {
  const [opened, setOpened] = useState<number | null>(null);
  const isPhoto = (item: ContentMedia) =>
    mediaKind(item) === 'image' && Boolean(safeMediaUrl(item.url));
  const pictures = items.filter(isPhoto);
  const total = items.length + files.length;
  const rename = (index: number, name: string) =>
    onChange(
      items.map((value, position) =>
        position === index ? { ...value, name } : value,
      ),
    );
  return (
    <fieldset className="r-media" disabled={disabled}>
      <legend>
        Gambar dan lampiran{' '}
        <span>
          {total} dari {limit}
        </span>
      </legend>
      {total > 0 && (
        <ul>
          {items.map((item, index) => {
            const photo = isPhoto(item);
            const caption = photo ? captionOf(item.name) : item.name;
            return (
              <li key={`${item.url}-${index}`}>
                {photo ? (
                  <button
                    type="button"
                    className="r-media-thumb"
                    aria-label={`Lihat file ${index + 1}`}
                    onClick={() => setOpened(pictures.indexOf(item))}
                  >
                    <img src={safeMediaUrl(item.url)} alt="" loading="lazy" />
                  </button>
                ) : (
                  <span className="r-media-thumb">
                    {mediaKind(item) === 'video' ? <Film /> : <FileText />}
                  </span>
                )}
                <div>
                  <label>
                    {photo ? 'Keterangan foto' : 'Nama file'}
                    <input
                      value={caption}
                      maxLength={255}
                      placeholder={photo ? 'Opsional' : undefined}
                      onChange={(event) =>
                        rename(
                          index,
                          // A photo needs some name; this one is never shown.
                          photo
                            ? event.target.value || 'Dokumentasi'
                            : event.target.value,
                        )
                      }
                    />
                  </label>
                  {!photo && <MediaActions media={item} />}
                </div>
                <button
                  type="button"
                  className="r-media-remove"
                  aria-label={`Lepas file ${index + 1}${caption ? `, ${caption}` : ''}`}
                  title="Lepas file ini"
                  onClick={() =>
                    onChange(items.filter((_, position) => position !== index))
                  }
                >
                  <Trash2 />
                </button>
              </li>
            );
          })}
          {files.map((file, index) => (
            <WaitingFile
              key={`${file.name}-${file.lastModified}-${index}`}
              file={file}
              onRemove={() =>
                onFilesChange(files.filter((_, position) => position !== index))
              }
            />
          ))}
        </ul>
      )}
      {total > limit && (
        <p role="alert">
          Terlalu banyak file. Lepas {total - limit} file sebelum menyimpan.
        </p>
      )}
      {total < limit && (
        <div className="r-media-add">
          <label className="v9-drop">
            <ImagePlus />
            <b>
              {documents
                ? 'Tambah gambar, video, atau dokumen'
                : 'Tambah gambar atau video'}
            </b>
            <small>Pilih atau seret ke sini, maksimal 20 MB per file</small>
            <input
              type="file"
              multiple
              accept={
                documents
                  ? 'image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt'
                  : 'image/*,video/*'
              }
              onChange={(event) => {
                onFilesChange([
                  ...files,
                  ...Array.from(event.target.files ?? []),
                ]);
                event.target.value = '';
              }}
            />
          </label>
        </div>
      )}
      {items.length > 0 && (
        <small>File yang dilepas tetap ada di pustaka media.</small>
      )}
      {opened !== null && pictures[opened] && (
        <PhotoViewer
          photos={pictures.map((item, index) => ({
            url: safeMediaUrl(item.url),
            caption: captionOf(item.name),
            alt: captionOf(item.name) || `Foto ${index + 1}`,
          }))}
          start={opened}
          title="Gambar dan lampiran"
          onClose={() => setOpened(null)}
        />
      )}
    </fieldset>
  );
}
