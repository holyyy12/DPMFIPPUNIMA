'use client';
import { useState } from 'react';
import type { ContentMedia } from '@/lib/content-media';
import { mediaKind, safeMediaUrl } from '@/lib/media-access';
import { MediaActions } from './media-actions';
import { type Photo, PhotoViewer } from './photo-viewer';

/** More photos than this stay behind the last tile. */
const TILES = 5;

/** A name typed by an editor is a caption; a bare file name says nothing. */
const captionOf = (name: string) =>
  /\.[a-z0-9]{2,5}$/i.test(name.trim()) || name === 'Dokumentasi' ? '' : name;

export function ContentGallery({
  items,
  title = 'Galeri',
}: {
  items: ContentMedia[];
  title?: string;
}) {
  const [opened, setOpened] = useState<number | null>(null);
  const isPhoto = (item: ContentMedia) =>
    mediaKind(item) === 'image' && Boolean(safeMediaUrl(item.url));
  const pictures = items.filter(isPhoto);
  const files = items.filter((item) => !isPhoto(item));
  const photos: Photo[] = pictures.map((item, index) => {
    const caption = captionOf(item.name);
    return {
      url: safeMediaUrl(item.url),
      caption,
      alt: caption || `${title}, foto ${index + 1}`,
    };
  });
  const tiles = photos.slice(0, TILES);
  const hidden = photos.length - tiles.length;
  return (
    <>
      {photos.length > 0 && (
        <div className="r-mosaic" data-count={tiles.length}>
          <div>
            {tiles.map((photo, index) => {
              const more = hidden > 0 && index === TILES - 1;
              return (
                <button
                  type="button"
                  key={`${photo.url}-${index}`}
                  onClick={() => setOpened(index)}
                  aria-label={
                    more
                      ? `Buka foto ${index + 1}, dan ${hidden} foto lainnya`
                      : `Buka foto ${index + 1} dari ${photos.length}`
                  }
                >
                  <img loading="lazy" src={photo.url} alt={photo.alt} />
                  {more && <span>+{hidden}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {files.length > 0 && (
        <div className="content-media-gallery">
          {files.map((item, index) => (
            <figure key={`${item.url}-${index}`}>
              {mediaKind(item) === 'video' ? (
                <video
                  controls
                  preload="metadata"
                  src={item.url}
                  aria-label={item.name}
                />
              ) : (
                <p>{item.name}</p>
              )}
              <figcaption>{item.name}</figcaption>
              <MediaActions media={item} />
            </figure>
          ))}
        </div>
      )}
      {opened !== null && (
        <PhotoViewer
          photos={photos}
          start={opened}
          title={title}
          onClose={() => setOpened(null)}
        />
      )}
    </>
  );
}
