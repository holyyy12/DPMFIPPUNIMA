'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useState } from 'react';
import { ArrowRight, Search, Send } from 'lucide-react';
import { PublicHeader } from './public-header';
import { LogoPhilosophy } from './logo-philosophy';
import { TeamPhoto } from './team-photo';
import { PublicFooter } from './public-footer';
import { PublicComments } from './public-comments';
import { HomeSurveyCard } from './home-survey-card';
import { ContentGallery } from './content-gallery';
import { OrganizationLogo } from './organization-logo';
import { contentMedia } from '@/lib/content-media';
import { DdasOutcomes } from './ddas-outcomes';
import { DdasWorkspace } from './ddas-workspace';
import { usePublicPortal } from './use-public-portal';
import { contentType } from '@/lib/labels';
import {
  formatPublicDate,
  type PublicContent,
  publicAssetUrl,
} from '@/lib/public-portal';
import { AspirationJourney } from './aspiration-journey';
import { AspirationScale } from './aspiration-scale';
import { CountUp, RisingWords } from './motion';
import { RouteLine } from './route-line';

export function PublicFrame({ children }: { children: React.ReactNode }) {
  const home = usePathname() === '/';
  return (
    <main className="v4-public v5-public">
      <PublicHeader />
      {children}
      <section className="v4-public-cta">
        {home && <RouteLine />}
        <div className="v5-shell">
          <h2>Sampaikan keluhan atau usulan Anda ke DPM</h2>
          <Link href="/ddas">
            <Send /> Kirim aspirasi
          </Link>
        </div>
      </section>
      <PublicFooter />
    </main>
  );
}

export function V4Home() {
  const { data, loading, error } = usePublicPortal();
  const ready = !loading && !error;
  const savedHome = (data.settings['site.home'] ??
    data.settings['site_content.home_hero'] ??
    {}) as Partial<{
    title: string;
    subtitle: string;
    paragraph: string;
    image: string;
    cta1: string;
    cta1Href: string;
    cta2: string;
    cta2Href: string;
  }>;
  // The admin form saves the old bundled photo as its default value; only a
  // photo that was really uploaded replaces the team photo.
  const customImage = /^\/(fipp-campus|dpm-2026)/.test(savedHome.image ?? '')
    ? undefined
    : savedHome.image;
  const [lead, ...moreNews] = data.contents
    .filter((item) => item.content_type === 'berita')
    .slice(0, 4);
  const studies = data.contents
    .filter((item) => item.content_type === 'd-sight')
    .slice(0, 4);
  const facts = [
    [data.ddas.total, 'aspirasi masuk'],
    [data.ddas.completed, 'aspirasi selesai'],
    [
      data.contents.filter((item) => item.content_type === 'program').length,
      'program kerja',
    ],
    [data.organizations.length, 'ORMAWA aktif'],
  ] as const;
  return (
    <PublicFrame>
      <section
        className={customImage ? 'v5-home-hero' : 'v5-home-hero r-team-hero'}
        style={
          customImage
            ? ({ '--campus': `url(${customImage})` } as React.CSSProperties)
            : undefined
        }
      >
        {!customImage && <TeamPhoto />}
        <div className="v5-shell">
          <div className="v5-hero-copy">
            <h1>
              <RisingWords
                text={
                  savedHome.subtitle ||
                  'Aspirasi, Legislasi, dan Pengawasan Mahasiswa'
                }
              />
            </h1>
            <p>
              {savedHome.paragraph ??
                'DPM FIPP UNIMA membawa aspirasi mahasiswa ke fakultas. Kirim keluhan atau usulan Anda, lalu pantau perkembangannya dengan nomor tiket.'}
            </p>
            <div>
              <Link
                className="v6-cta v6-cta-primary"
                href={savedHome.cta2Href || '/ddas'}
              >
                <Send /> {savedHome.cta2 || 'Kirim aspirasi'}
              </Link>
              <Link
                className="v6-cta v6-cta-secondary"
                href={savedHome.cta1Href || '/tentang'}
              >
                {savedHome.cta1 || 'Tentang DPM'}
              </Link>
            </div>
          </div>
          {ready ? (
            <dl className="r-facts">
              {facts.map(([value, label]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <CountUp value={value} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="r-hero-status" role="status">
              {loading ? 'Memuat data terbaru…' : error}
            </p>
          )}
        </div>
      </section>

      {lead && (
        <section className="v5-shell r-section">
          <header className="r-head">
            <h2>Berita terbaru</h2>
            <Link href="/d-sight#berita">
              Semua berita <ArrowRight />
            </Link>
          </header>
          <div className={moreNews.length ? 'r-news' : 'r-news r-news-single'}>
            <Link className="r-lead" href={`/berita/${lead.slug}`}>
              {publicAssetUrl(lead) && (
                <span className="r-photo">
                  <img src={publicAssetUrl(lead)} alt="" />
                </span>
              )}
              <small>
                {formatPublicDate(lead.published_at ?? lead.updated_at)}
              </small>
              <h3>{lead.title}</h3>
              {lead.summary && <p>{lead.summary}</p>}
            </Link>
            {moreNews.length > 0 && (
              <div className="r-news-list">
                {moreNews.map((item) => (
                  <Link href={`/berita/${item.slug}`} key={item.id}>
                    {publicAssetUrl(item) && (
                      <span className="r-photo">
                        <img src={publicAssetUrl(item)} alt="" loading="lazy" />
                      </span>
                    )}
                    <span>
                      <small>
                        {formatPublicDate(item.published_at ?? item.updated_at)}
                      </small>
                      <b>{item.title}</b>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <AspirationJourney ddas={data.ddas} ready={ready} />

      {ready && <AspirationScale ddas={data.ddas} />}

      <DdasOutcomes items={data.outcomes} more />

      <section className="v5-shell r-section r-insight">
        {studies.length > 0 && (
          <div>
            <header className="r-head">
              <h2>Kajian D-SIGHT</h2>
              <Link href="/d-sight">
                Semua kajian <ArrowRight />
              </Link>
            </header>
            <div className="r-studies">
              {studies.map((item) => (
                <Link href={`/berita/${item.slug}`} key={item.id}>
                  <span>
                    <b>{item.title}</b>
                    <small>
                      {formatPublicDate(item.published_at ?? item.updated_at)}
                    </small>
                  </span>
                  <ArrowRight />
                </Link>
              ))}
            </div>
          </div>
        )}
        <div className="r-survey">
          <HomeSurveyCard />
        </div>
      </section>

      {data.organizations.length > 0 && (
        <section className="v5-shell r-section r-ormawa">
          <header className="r-head">
            <h2>ORMAWA di FIPP</h2>
            <Link href="/ormawa">
              Kenali semua ORMAWA <ArrowRight />
            </Link>
          </header>
          <div className="r-ormawa-list">
            {data.organizations.slice(0, 8).map((item) => (
              <Link href={`/ormawa/${item.slug}`} key={item.slug}>
                <OrganizationLogo
                  name={item.name}
                  shortName={item.shortName}
                  logo={item.contact?.logo}
                />
                <b>{item.shortName || item.name}</b>
              </Link>
            ))}
          </div>
        </section>
      )}
    </PublicFrame>
  );
}

type OrganizationPerson = {
  id?: number;
  role: string;
  name: string;
  unit: string;
  image?: string;
};

const isHead = (person: OrganizationPerson) =>
  /^(ketua|koordinator)\b/i.test((person.role ?? '').trim());

const leaderOrder = [/^ketua\b/i, /^wakil ketua\b/i, /^sekretaris\b/i];

/**
 * Ketua, Wakil Ketua and Sekretaris lead the page in that order. Everyone else,
 * including the head of a commission, is listed under their unit.
 */
function arrangeOrganization(people: OrganizationPerson[]) {
  const leaders: Array<{ person: OrganizationPerson; rank: number }> = [];
  const units = new Map<string, OrganizationPerson[]>();
  for (const person of people) {
    const role = (person.role ?? '').trim();
    const unit = (person.unit ?? '').trim().replace(/\s+/g, ' ');
    const rank = leaderOrder.findIndex((pattern) => pattern.test(role));
    if (rank >= 0 && !/komisi/i.test(`${role} ${unit}`)) {
      leaders.push({ person, rank });
    } else {
      const name = unit || 'Pengurus lainnya';
      units.set(name, [...(units.get(name) ?? []), person]);
    }
  }
  return {
    leaders: leaders
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          a.person.role.localeCompare(b.person.role, 'id', { numeric: true }),
      )
      .map(({ person }) => person),
    units: [...units]
      .sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true }))
      .map(([unit, members]): [string, OrganizationPerson[]] => [
        unit,
        // The head of the unit first, the rest in the saved order.
        [...members].sort((a, b) => Number(isHead(b)) - Number(isHead(a))),
      ]),
  };
}

function PersonCard({ person }: { person: OrganizationPerson }) {
  const photo =
    person.image && person.image !== '/dpm-crest.png' ? person.image : '';
  return (
    <article>
      <img
        className={photo ? undefined : 'r-no-photo'}
        src={photo || '/dpm-crest.png'}
        alt={photo ? `Foto ${person.name}` : ''}
      />
      <span>
        <small>{person.role}</small>
        <b>{person.name}</b>
      </span>
    </article>
  );
}

export function V4About() {
  const { data, loading, error } = usePublicPortal();
  const about = data.settings['site.about'] as
    | { description?: string }
    | undefined;
  const organizationMembers =
    (data.settings['site.organization_structure'] as
      | OrganizationPerson[]
      | undefined) ?? [];
  const { leaders, units } = arrangeOrganization(organizationMembers);
  return (
    <PublicFrame>
      <section className="v5-about-hero r-team-hero">
        <TeamPhoto />
        <div className="v5-shell">
          <small>Profil</small>
          <h1 className="v5-shell-h1">Tentang DPM FIPP UNIMA</h1>
          <h2 className="v5-shell-h2">
            Representasi, Aspirasi, Legislasi, dan Pengawasan Mahasiswa
          </h2>
          {about?.description && (
            <p className="v5-shell-p">{about.description}</p>
          )}
          {data.period.name && (
            <p className="v5-shell-p">Periode {data.period.name}</p>
          )}
        </div>
      </section>
      {(loading || error) && (
        <p className="v5-shell v5-filter-empty">
          {loading ? 'Memuat data publik…' : error}
        </p>
      )}
      <LogoPhilosophy />
      <section className="v5-shell v5-org">
        <header>
          <h2 className="v5-shell-h2">Struktur organisasi</h2>
        </header>
        {leaders.length > 0 && (
          <div className="v6-org-people r-leaders">
            {leaders.map((person, index) => (
              <PersonCard key={person.id ?? index} person={person} />
            ))}
          </div>
        )}
        {units.map(([unit, people]) => (
          <section className="r-unit" key={unit}>
            <h3>{unit}</h3>
            <div className="v6-org-people">
              {people.map((person, index) => (
                <PersonCard key={person.id ?? index} person={person} />
              ))}
            </div>
          </section>
        ))}
        <section className="v5-about-ormawa">
          <div>
            <h2>Organisasi mahasiswa di FIPP</h2>
            <Link href="/ormawa">
              Lihat daftar ORMAWA <ArrowRight />
            </Link>
          </div>
          <div className="v5-logo-cloud">
            {data.organizations.map((x) => (
              <Link
                href={`/ormawa/${x.slug}`}
                key={x.slug}
                style={{ background: '#075d46' }}
              >
                <OrganizationLogo
                  name={x.name}
                  shortName={x.shortName}
                  logo={x.contact?.logo}
                />
              </Link>
            ))}
          </div>
        </section>
      </section>
    </PublicFrame>
  );
}

const yearOf = (item: PublicContent) =>
  String(new Date(item.published_at ?? item.updated_at).getFullYear());
export function V4Publications() {
  const { data, loading, error } = usePublicPortal();
  const [type, setType] = useState('Semua');
  const [unit, setUnit] = useState('Semua');
  const [year, setYear] = useState('Semua');
  const [sort, setSort] = useState('Terbaru');
  const [query, setQuery] = useState('');
  const publications = data.contents.filter(
    (item) => !['program', 'page'].includes(item.content_type ?? ''),
  );
  const filtered = useMemo(
    () =>
      publications
        .filter(
          (item) =>
            (type === 'Semua' || item.content_type === type) &&
            (unit === 'Semua' || item.unit_name === unit) &&
            (year === 'Semua' || yearOf(item) === year) &&
            `${contentType(item.content_type)} ${item.title} ${item.summary}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .sort((a, b) =>
          sort === 'A–Z'
            ? a.title.localeCompare(b.title)
            : sort === 'Terlama'
              ? new Date(a.published_at ?? a.updated_at).getTime() -
                new Date(b.published_at ?? b.updated_at).getTime()
              : new Date(b.published_at ?? b.updated_at).getTime() -
                new Date(a.published_at ?? a.updated_at).getTime(),
        ),
    [publications, type, unit, year, sort, query],
  );
  return (
    <PublicFrame>
      <section className="v4-publication-hero">
        <div className="v5-shell">
          <small>Publikasi</small>
          <h1>Semua publikasi</h1>
          <p>
            Berita, kajian, laporan DPM, dan arsip ORMAWA dalam satu daftar.
          </p>
        </div>
      </section>
      {(loading || error) && (
        <p className="v5-shell v5-filter-empty">
          {loading ? 'Memuat data publik…' : error}
        </p>
      )}
      <section className="v5-shell">
        {publications.length > 0 && (
          <div className="v4-pub-filters">
            <label>
              <span>Jenis</span>
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
              >
                <option value="Semua">Semua jenis</option>
                {[
                  ...new Set(
                    publications
                      .map((item) => item.content_type)
                      .filter(Boolean),
                  ),
                ].map((item) => (
                  <option key={item} value={item}>
                    {contentType(item)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Unit</span>
              <select
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
              >
                <option value="Semua">Semua unit</option>
                {[
                  ...new Set(
                    publications.map((item) => item.unit_name).filter(Boolean),
                  ),
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Tahun</span>
              <select
                value={year}
                onChange={(event) => setYear(event.target.value)}
              >
                <option value="Semua">Semua tahun</option>
                {[...new Set(publications.map(yearOf))]
                  .sort()
                  .reverse()
                  .map((item) => (
                    <option key={item}>{item}</option>
                  ))}
              </select>
            </label>
            <label>
              <span>Urutkan</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
              >
                <option>Terbaru</option>
                <option>Terlama</option>
                <option>A–Z</option>
              </select>
            </label>
            <label>
              <span>Pencarian</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari publikasi..."
              />
            </label>
          </div>
        )}
        <div className="v4-pub-grid">
          {filtered.map((p) => (
            <article key={p.id}>
              {publicAssetUrl(p) && (
                <div style={{ backgroundImage: `url(${publicAssetUrl(p)})` }} />
              )}
              <small>
                {contentType(p.content_type)} ·{' '}
                {formatPublicDate(p.published_at ?? p.updated_at)}
              </small>
              <h2>{p.title}</h2>
              <p>{p.summary}</p>
              <Link href={`/berita/${p.slug}`}>
                Baca selengkapnya <ArrowRight />
              </Link>
            </article>
          ))}
          {!loading && !error && !filtered.length && (
            <p className="v5-filter-empty">
              {publications.length
                ? 'Tidak ada publikasi yang cocok.'
                : 'Belum ada publikasi yang diterbitkan.'}
            </p>
          )}
        </div>
      </section>
    </PublicFrame>
  );
}
export function V4PublicationDetail({ slug }: { slug: string }) {
  const { data, loading, error } = usePublicPortal();
  const article = data.contents.find((item) => item.slug === slug);
  const related = data.contents
    .filter((item) => item.content_type === 'berita' && item.id !== article?.id)
    .slice(0, 3);
  return (
    <PublicFrame>
      <section className="v5-shell v4-article-layout">
        <article>
          {article && publicAssetUrl(article) && (
            <div
              className="v4-article-image"
              style={{ backgroundImage: `url(${publicAssetUrl(article)})` }}
            />
          )}
          <span className="v4-tag">
            {contentType(article?.content_type, 'Berita')}
          </span>
          <h1>
            {article?.title ??
              (loading ? 'Memuat publikasi…' : 'Publikasi tidak ditemukan')}
          </h1>
          <small>
            DPM FIPP UNIMA ·{' '}
            {formatPublicDate(article?.published_at ?? article?.updated_at)}
          </small>
          {(!article ||
            !(article.body as { blocks?: { text?: string }[] })?.blocks?.some(
              (b) => b.text?.trim(),
            )) && (
            <p>{article?.summary || error || 'Tulisan ini tidak ditemukan.'}</p>
          )}
          {article && (
            <>
              {(
                (article.body as { blocks?: { text?: string }[] })?.blocks ?? []
              )
                .filter((b) => b.text?.trim())
                .map((b, i) => (
                  <p key={i} style={{ whiteSpace: 'pre-wrap' }}>
                    {b.text}
                  </p>
                ))}
              <ContentGallery items={contentMedia(article)} />
              <PublicComments slug={article.slug} />
            </>
          )}
        </article>
        <aside>
          <h3>Berita terkait</h3>
          {related.map((x) => (
            <Link href={`/berita/${x.slug}`} key={x.slug}>
              {publicAssetUrl(x) && (
                <span
                  style={{ backgroundImage: `url(${publicAssetUrl(x)})` }}
                />
              )}
              <b>{x.title}</b>
            </Link>
          ))}
        </aside>
      </section>
    </PublicFrame>
  );
}
export function V4Ddas({ emailUpdates }: { emailUpdates: boolean }) {
  const { data } = usePublicPortal();
  return (
    <PublicFrame>
      <section className="v5-ddas-intro">
        <RouteLine />
        <div className="v5-shell">
          <span>D-DAS</span>
          <h1>Data, Dialog, Aspirasi, Solusi</h1>
          <p>
            Kirim keluhan atau usulan ke DPM, lalu ikuti perkembangannya dengan
            nomor tiket dan kode pelacakan.
          </p>
          <nav className="r-jump" aria-label="Pilih layanan aspirasi">
            <a href="#kirim-aspirasi">
              <Send /> Kirim aspirasi
            </a>
            <a href="#lacak-aspirasi">
              <Search /> Lacak aspirasi
            </a>
          </nav>
          <small>
            Isi terenkripsi, boleh tanpa nama, dan ada kabar perkembangan
          </small>
        </div>
      </section>
      <DdasWorkspace emailUpdates={emailUpdates} />
      <DdasOutcomes items={data.outcomes} />
    </PublicFrame>
  );
}
