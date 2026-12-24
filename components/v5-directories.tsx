'use client';

import Link from 'next/link';
import { ContentGallery } from './content-gallery';
import { OrganizationLogo } from './organization-logo';
import { MediaActions } from './media-actions';
import { contentMedia } from '@/lib/content-media';
import { PublicSurveys } from './public-surveys';
import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileArchive,
  FileText,
  Play,
  Search,
  Vote,
} from 'lucide-react';
import { PinnedMark } from './pinned-mark';
import { PublicFrame } from './v4-public';
import { CountUp } from './motion';
import { usePublicPortal } from './use-public-portal';
import {
  isPinned,
  newsOf,
  formatPublicDate,
  publicAssetUrl,
  type PublicContent,
} from '@/lib/public-portal';

type ContentMetadata = {
  category?: string;
  fileFormat?: string;
  fileSize?: string;
  downloadUrl?: string;
  topic?: string;
  period?: string;
  program?: { unit?: string; media?: string; image?: string };
};
const metadata = (item: PublicContent) => (item.seo ?? {}) as ContentMetadata;
const categoryOf = (item: PublicContent, fallback: string) =>
  metadata(item).category ?? metadata(item).topic ?? fallback;
function downloadUrl(item: PublicContent) {
  const attachment = contentMedia(item)[0];
  if (attachment) return attachment.url;
  const direct = metadata(item).downloadUrl;
  if (direct) return direct;
  return item.featured_object_path ? publicAssetUrl(item) : '';
}
function filesOf(item: PublicContent, url: string) {
  const files = contentMedia(item);
  return files.length ? files : [{ url, name: item.title }];
}
function archiveOwner(item: PublicContent) {
  const owner = (item.body as { owner?: string } | undefined)?.owner;
  return owner || item.organization_name || item.unit_name || 'DPM FIPP';
}
function programView(item: PublicContent) {
  const detail = metadata(item).program ?? {};
  return {
    ...item,
    copy: item.summary,
    unit: detail.unit ?? item.unit_name ?? item.organization_name ?? 'DPM FIPP',
    media: detail.media ?? 'photo',
    image: publicAssetUrl(item),
    progress: item.progress_percent ?? 0,
    success: item.success_percent ?? 0,
    updateNote: item.public_note || 'Belum ada pembaruan publik.',
  };
}
export function Hero({
  eyebrow,
  title,
  copy,
}: {
  eyebrow: string;
  title: string;
  copy: string;
}) {
  return (
    <section className="v5-directory-hero">
      <div className="v5-shell">
        <span>{eyebrow}</span>
        <h1>{title}</h1>
        {copy && <p>{copy}</p>}
      </div>
    </section>
  );
}

const offline = 'Data belum dapat dimuat. Muat ulang halaman ini.';

export function ProgramsPage() {
  const { data, loading, error } = usePublicPortal();
  const programs = data.contents
    .filter((item) => item.content_type === 'program')
    .map(programView);
  return (
    <PublicFrame>
      <Hero
        eyebrow="Program kerja"
        title="Kegiatan yang DPM kerjakan"
        copy=""
      />
      <section className="v5-shell v5-program-grid">
        {programs.map((program) => (
          <article key={program.id}>
            {program.image && (
              <div
                className="v5-program-media"
                style={{ backgroundImage: `url(${program.image})` }}
              >
                {program.media === 'video' && (
                  <span>
                    <Play /> Video
                  </span>
                )}
              </div>
            )}
            <div>
              <small>{program.unit}</small>
              <h2>{program.title}</h2>
              <p>{program.copy}</p>
              <label>
                Progres program{' '}
                <b>
                  <CountUp value={program.progress} />%
                </b>
                <i>
                  <em style={{ width: `${program.progress}%` }} />
                </i>
              </label>
              <label>
                Indikator keberhasilan{' '}
                <b>
                  <CountUp value={program.success} />%
                </b>
                <i>
                  <em style={{ width: `${program.success}%` }} />
                </i>
              </label>
              <Link href={`/program/${program.slug}`}>
                Lihat program <ArrowRight />
              </Link>
            </div>
          </article>
        ))}
        {!loading && !error && !programs.length && (
          <p className="v5-filter-empty">
            Belum ada program kerja yang diterbitkan.
          </p>
        )}
        {error && <p className="v5-filter-empty">{offline}</p>}
      </section>
    </PublicFrame>
  );
}

export function ProgramDetailPage({ slug }: { slug: string }) {
  const { data, loading } = usePublicPortal();
  const programs = data.contents
    .filter((item) => item.content_type === 'program')
    .map(programView);
  const program = programs.find((item) => item.slug === slug);
  if (loading)
    return (
      <PublicFrame>
        <section className="v5-shell v5-program-detail">
          <p>Memuat program…</p>
        </section>
      </PublicFrame>
    );
  if (!program)
    return (
      <PublicFrame>
        <section className="v5-shell v5-program-detail">
          <Link href="/program">
            <ArrowLeft /> Semua program
          </Link>
          <h1>Program tidak ditemukan</h1>
          <p>Program ini belum terbit atau sudah ditarik.</p>
        </section>
      </PublicFrame>
    );
  return (
    <PublicFrame>
      <section className="v5-shell v5-program-detail">
        <Link href="/program">
          <ArrowLeft /> Semua program
        </Link>
        <div
          className="v5-program-detail-hero"
          style={
            program.image
              ? {
                  backgroundImage: `linear-gradient(90deg,#041c15e6,#041c1540),url(${program.image})`,
                }
              : undefined
          }
        >
          <span>{program.unit}</span>
          <h1>{program.title}</h1>
          <p>{program.copy}</p>
        </div>
        <div className="v5-program-detail-grid">
          <article>
            <h2>Publikasi program</h2>
            <p>{program.updateNote}</p>
            <ContentGallery
              items={contentMedia(program)}
              title={program.title}
            />
          </article>
          <aside>
            <h2>Progres</h2>
            <strong>
              <CountUp value={program.progress} />%
            </strong>
            <i>
              <em style={{ width: `${program.progress}%` }} />
            </i>
            <p>
              <CheckCircle2 /> Indikator keberhasilan: <b>{program.success}%</b>
            </p>
            <p>
              <CheckCircle2 /> Pembaruan terakhir:{' '}
              {formatPublicDate(
                program.progress_updated_at ?? program.updated_at,
              )}
            </p>
          </aside>
        </div>
      </section>
    </PublicFrame>
  );
}

export function SightPage() {
  const { data, loading, error } = usePublicPortal();

  const studies = data.contents.filter(
    (item) => item.content_type === 'd-sight',
  );
  const news = newsOf(data.contents);
  return (
    <PublicFrame>
      <Hero
        eyebrow="D-SIGHT"
        title="Berita, kajian, dan survei mahasiswa"
        copy="Baca kabar dan kajian DPM, lalu isi survei yang sedang dibuka."
      />
      <section className="v5-shell v5-domain-tabs">
        <a href="#kajian">Kajian</a>
        <a href="#survei">Survei</a>
        <a href="#berita">Berita</a>
      </section>
      <section className="v5-shell v5-domain-section" id="kajian">
        <header>
          <span>
            <BarChart3 />
          </span>
          <div>
            <h2>Kajian terbaru</h2>
            <p>Kajian DPM beserta rekomendasinya.</p>
          </div>
        </header>
        <div className="v5-study-cards">
          {studies.map((item) => (
            <article key={item.id}>
              <span>{categoryOf(item, 'Kajian')}</span>
              <h3>{item.title}</h3>
              <p>Diterbitkan {formatPublicDate(item.published_at)}</p>
              <Link href={`/berita/${item.slug}`}>
                Baca kajian <ArrowRight />
              </Link>
            </article>
          ))}
        </div>
        {!loading && !studies.length && (
          <p className="v5-filter-empty">
            {error ? offline : 'Belum ada kajian yang diterbitkan.'}
          </p>
        )}
      </section>
      <section className="v5-shell v5-domain-section" id="survei">
        <header>
          <span>
            <Vote />
          </span>
          <div>
            <h2>Survei dan hasil sementara</h2>
            <p>
              Pilih satu isu. Yang tampil hanya jumlah pilihan, tanpa nama
              pengisi.
            </p>
          </div>
        </header>
        <PublicSurveys />
      </section>
      <section className="v5-shell v5-domain-section" id="berita">
        <header>
          <span>
            <FileText />
          </span>
          <div>
            <h2>Berita</h2>
            <p>Kabar kegiatan DPM dan isu mahasiswa.</p>
          </div>
        </header>
        <div className="v5-news-grid">
          {news.map((item) => (
            <Link
              href={`/berita/${item.slug}`}
              key={item.id}
              data-pinned={isPinned(item) || undefined}
            >
              {publicAssetUrl(item) && (
                <img src={publicAssetUrl(item)} alt="" />
              )}
              <span>
                {isPinned(item) && <PinnedMark />}
                <b>{item.title}</b>
                {isPinned(item) && item.summary && <p>{item.summary}</p>}
                <small>{formatPublicDate(item.published_at)}</small>
              </span>
            </Link>
          ))}
        </div>
        {!loading && !news.length && (
          <p className="v5-filter-empty">
            {error ? offline : 'Belum ada berita yang diterbitkan.'}
          </p>
        )}
      </section>
    </PublicFrame>
  );
}

export function TracePage() {
  const { data, loading, error } = usePublicPortal();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('Semua');
  const [period, setPeriod] = useState('Semua');
  const items = data.contents.filter((item) => item.content_type === 'd-trace');
  const categories = [
    ...new Set(items.map((item) => categoryOf(item, 'Publikasi'))),
  ].sort();
  const periods = [
    ...new Set(
      items
        .map((item) => metadata(item).period ?? data.period.name ?? '')
        .filter(Boolean),
    ),
  ].sort();
  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const itemPeriod = metadata(item).period ?? data.period.name ?? '';
        return (
          (category === 'Semua' ||
            categoryOf(item, 'Publikasi') === category) &&
          (period === 'Semua' || itemPeriod === period) &&
          `${item.title} ${item.summary}`
            .toLowerCase()
            .includes(query.toLowerCase())
        );
      }),
    [items, query, category, period, data.period.name],
  );
  return (
    <PublicFrame>
      <Hero
        eyebrow="D-TRACE"
        title="Laporan dan surat resmi DPM"
        copy="Dokumen yang DPM FIPP keluarkan. Pilih periodenya, lalu baca atau unduh."
      />
      <section className="v5-shell">
        {items.length > 0 && (
          <div className="v5-data-toolbar">
            <label>
              <Search />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari laporan atau surat"
              />
            </label>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="Semua">Semua kategori</option>
              {categories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="Semua">Semua periode</option>
              {periods.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        )}
        <div className="v5-trace-list">
          {filtered.map((item) => {
            const url = downloadUrl(item);
            return (
              <article key={item.id}>
                <span>
                  <FileText />
                </span>
                <div>
                  <small>{categoryOf(item, 'Publikasi')}</small>
                  <h2>{item.title}</h2>
                  <p>
                    {formatPublicDate(item.published_at)}
                    {metadata(item).fileFormat
                      ? ` · ${metadata(item).fileFormat}`
                      : ''}
                  </p>
                </div>
                {url ? (
                  <MediaActions
                    media={contentMedia(item)[0] ?? { url, name: item.title }}
                    files={filesOf(item, url)}
                    title={item.title}
                    label="D-TRACE · Laporan dan surat resmi"
                  />
                ) : (
                  <p className="r-no-file">Berkas belum tersedia</p>
                )}
              </article>
            );
          })}
        </div>
        {!loading && !filtered.length && (
          <p className="v5-filter-empty">
            {error
              ? offline
              : items.length
                ? 'Tidak ada dokumen yang cocok.'
                : 'Belum ada laporan atau surat yang diterbitkan.'}
          </p>
        )}
      </section>
    </PublicFrame>
  );
}

export function DarPage() {
  const { data, loading, error } = usePublicPortal();
  const [query, setQuery] = useState('');
  const [organization, setOrganization] = useState('Semua');
  const [period, setPeriod] = useState('Semua');
  const items = data.contents.filter((item) => item.content_type === 'd-dar');
  const organizations = [
    ...new Set(items.map((item) => archiveOwner(item))),
  ].sort();
  const periods = [
    ...new Set(
      items
        .map((item) => metadata(item).period ?? data.period.name ?? '')
        .filter(Boolean),
    ),
  ].sort();
  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const owner = archiveOwner(item);
        const itemPeriod = metadata(item).period ?? data.period.name ?? '';
        return (
          (organization === 'Semua' || owner === organization) &&
          (period === 'Semua' || itemPeriod === period) &&
          `${owner} ${item.title} ${item.summary}`
            .toLowerCase()
            .includes(query.toLowerCase())
        );
      }),
    [items, query, organization, period, data.period.name],
  );
  return (
    <PublicFrame>
      <Hero
        eyebrow="D-DAR"
        title="Arsip ORMAWA"
        copy="AD/ART, GBHK, GBHO, dan Konsideran Musyawarah dari setiap organisasi mahasiswa FIPP."
      />
      <section className="v5-shell">
        {items.length > 0 && (
          <div className="v5-data-toolbar">
            <label>
              <Search />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari dokumen atau organisasi"
              />
            </label>
            <select
              value={organization}
              onChange={(event) => setOrganization(event.target.value)}
            >
              <option value="Semua">Semua organisasi</option>
              {organizations.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              <option value="Semua">Semua periode</option>
              {periods.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        )}
        {filtered.length > 0 && (
          <div className="v5-archive-table">
            <div>
              <b>Organisasi</b>
              <b>Nama arsip</b>
              <b>Kategori</b>
              <b>Periode</b>
              <b>Format</b>
              <b>Aksi</b>
            </div>
            {filtered.map((item) => {
              const url = downloadUrl(item);
              return (
                <article key={item.id}>
                  <span>{archiveOwner(item)}</span>
                  <b>
                    <FileArchive />
                    {item.title}
                  </b>
                  <span>{categoryOf(item, 'Dokumen')}</span>
                  <span>
                    {metadata(item).period ?? data.period.name ?? '—'}
                  </span>
                  <span>
                    {contentMedia(item).length > 1
                      ? `${contentMedia(item).length} berkas`
                      : (metadata(item).fileFormat ??
                        contentMedia(item)[0]
                          ?.mimeType?.split('/')
                          .pop()
                          ?.toUpperCase() ??
                        '—')}
                    {metadata(item).fileSize
                      ? ` · ${metadata(item).fileSize}`
                      : ''}
                  </span>
                  {url ? (
                    <MediaActions
                      media={contentMedia(item)[0] ?? { url, name: item.title }}
                      files={filesOf(item, url)}
                      title={item.title}
                      label={`D-DAR · ${archiveOwner(item)}`}
                    />
                  ) : (
                    <p className="r-no-file">Berkas belum tersedia</p>
                  )}
                </article>
              );
            })}
          </div>
        )}
        {!loading && !filtered.length && (
          <p className="v5-filter-empty">
            {error
              ? offline
              : items.length
                ? 'Tidak ada arsip yang cocok.'
                : 'Belum ada arsip yang diterbitkan.'}
          </p>
        )}
      </section>
    </PublicFrame>
  );
}

export function OrmawaDirectory() {
  const { data, loading, error } = usePublicPortal();
  return (
    <PublicFrame>
      <Hero
        eyebrow="ORMAWA FIPP"
        title="Organisasi mahasiswa FIPP UNIMA"
        copy="Buka halaman tiap organisasi untuk melihat pengurus, program kerja, dan galerinya."
      />
      <section className="v5-shell v5-ormawa-grid">
        {data.organizations.map((item) => {
          const programs = data.contents.filter(
            (content) =>
              content.content_type === 'program' &&
              content.organization_id === item.id,
          );
          return (
            <article key={item.id}>
              <OrganizationLogo
                name={item.name}
                shortName={item.shortName}
                logo={item.contact?.logo}
              />
              <h2>{item.name}</h2>
              <p>{item.description}</p>
              {programs.length > 0 && (
                <small>{programs.length} program kerja</small>
              )}
              <Link href={`/ormawa/${item.slug}`}>
                Buka halaman ORMAWA <ArrowRight />
              </Link>
            </article>
          );
        })}
        {!loading && !data.organizations.length && (
          <p className="v5-filter-empty">
            {error ? offline : 'Belum ada ORMAWA yang terdaftar.'}
          </p>
        )}
      </section>
    </PublicFrame>
  );
}

export function OrmawaProfile({ slug }: { slug: string }) {
  const { data, loading } = usePublicPortal();
  const item = data.organizations.find(
    (organization) => organization.slug === slug,
  );
  if (loading)
    return (
      <PublicFrame>
        <section className="v5-shell">
          <p>Memuat halaman ORMAWA…</p>
        </section>
      </PublicFrame>
    );
  if (!item)
    return (
      <PublicFrame>
        <section className="v5-shell">
          <h1>ORMAWA tidak ditemukan</h1>
          <p>Halaman organisasi ini belum terbit atau sudah ditarik.</p>
          <Link href="/ormawa">Kembali ke daftar ORMAWA</Link>
        </section>
      </PublicFrame>
    );
  const programs = data.contents
    .filter(
      (content) =>
        content.content_type === 'program' &&
        content.organization_id === item.id,
    )
    .map(programView);
  const gallery = data.contents.filter(
    (content) =>
      content.organization_id === item.id && content.featured_object_path,
  );
  return (
    <PublicFrame>
      <section className="v5-ormawa-hero">
        <div className="v5-shell">
          <OrganizationLogo
            name={item.name}
            shortName={item.shortName}
            logo={item.contact?.logo}
          />
          <div>
            <small>Organisasi mahasiswa</small>
            <h1>{item.name}</h1>
            <p>{item.shortName}</p>
          </div>
        </div>
      </section>
      <section className="v5-shell v5-ormawa-profile">
        <article>
          <h2>Tentang organisasi</h2>
          <p>{item.description}</p>
          {item.members.length > 0 && (
            <>
              <h2>Pengurus</h2>
              <div className="v5-ormawa-programs">
                {item.members.map((member, index) => (
                  <section key={member.id}>
                    <b>{String(index + 1).padStart(2, '0')}</b>
                    <span>
                      <h3>{member.name}</h3>
                      <p>{member.position}</p>
                    </span>
                  </section>
                ))}
              </div>
            </>
          )}
          <h2>Program kerja</h2>
          {typeof item.contact?.programs === 'string' && (
            <p style={{ whiteSpace: 'pre-wrap' }}>{item.contact.programs}</p>
          )}
          <div className="v5-ormawa-programs">
            {programs.map((program, index) => (
              <section key={program.id}>
                <b>{String(index + 1).padStart(2, '0')}</b>
                <span>
                  <h3>{program.title}</h3>
                  <p>{program.copy}</p>
                </span>
              </section>
            ))}
          </div>
          {!programs.length && !item.contact?.programs && (
            <p>Belum ada program kerja yang dipublikasikan.</p>
          )}
        </article>
        <aside>
          <h2>Galeri ORMAWA</h2>
          <ContentGallery
            items={Array.isArray(item.contact?.media) ? item.contact.media : []}
            title={item.name}
          />
          <ContentGallery
            items={gallery.map((content) => ({
              url: publicAssetUrl(content),
              name: `Dokumentasi ${item.name}`,
              mimeType: 'image/jpeg',
            }))}
            title={item.name}
          />
          {!gallery.length && !Array.isArray(item.contact?.media) && (
            <p>Belum ada galeri yang dipublikasikan.</p>
          )}
          <Link href="/program">
            Lihat program kerja <ArrowRight />
          </Link>
        </aside>
      </section>
    </PublicFrame>
  );
}
