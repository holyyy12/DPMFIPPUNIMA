/** Plain-language names for values the database stores as keys. */
const named =
  (map: Record<string, string>) => (key?: string | null, fallback?: string) =>
    (key && map[key]) || fallback || (key ?? '').replaceAll('_', ' ');

export const contentType = named({
  berita: 'Berita',
  'd-sight': 'Kajian',
  'd-trace': 'Laporan DPM',
  'd-dar': 'Arsip ORMAWA',
  program: 'Program kerja',
});
export const contentStatus = named({
  draft: 'Draf',
  in_review: 'Menunggu persetujuan',
  changes_requested: 'Perlu diperbaiki',
  approved: 'Disetujui',
  scheduled: 'Terjadwal',
  published: 'Terbit',
  archived: 'Diarsipkan',
  withdrawn: 'Ditarik',
});
export const surveyStatus = named({
  draft: 'Draf',
  active: 'Dibuka',
  inactive: 'Ditutup',
  closed: 'Ditutup',
  archived: 'Diarsipkan',
});
export const ddasStatus = named({
  received: 'Diterima',
  triaged: 'Ditinjau',
  assigned: 'Diteruskan',
  in_progress: 'Ditindaklanjuti',
  waiting_for_information: 'Menunggu informasi',
  resolved: 'Selesai',
  closed: 'Ditutup',
  rejected_out_of_scope: 'Di luar kewenangan',
  reopened: 'Dibuka kembali',
});
/** Answer to "Apakah penanganannya membantu?" */
export const ratingLabel = named({
  helped: 'Membantu',
  partly: 'Sebagian',
  not_yet: 'Belum',
});
/** Why a case needs an answer now. */
export const waitingLabel = named({
  first: 'Belum ditanggapi',
  reply: 'Balasan belum dijawab',
  quiet: 'Seminggu tanpa kabar',
});
export const priorityLabel = named({
  low: 'Rendah',
  normal: 'Biasa',
  high: 'Tinggi',
  urgent: 'Mendesak',
});
export const roleLabel = named({
  super_admin: 'Super Admin',
  chairperson: 'Ketua',
  secretary: 'Sekretaris',
  organization_unit: 'Unit DPM',
  ormawa: 'ORMAWA',
  admin: 'Admin',
});
export const roleCopy = named({
  super_admin: 'Mengatur akun, izin, dan seluruh isi portal.',
  chairperson: 'Mengawal aspirasi, publikasi, komentar, dan tampilan situs.',
  secretary: 'Menyunting dan menyetujui tulisan sebelum terbit.',
  organization_unit:
    'Komisi atau bidang di DPM. Menangani aspirasi yang ditugaskan dan mengajukan tulisan unitnya.',
  ormawa:
    'Mengelola halaman ORMAWA sendiri dan aspirasi yang diteruskan DPM kepadanya.',
});
export const permissionCopy = named({
  'content.read.all': 'Melihat semua tulisan',
  'content.read.unit': 'Melihat tulisan unit sendiri',
  'content.update.all': 'Menyunting semua tulisan dan survei',
  'content.update.unit': 'Menyunting tulisan unit sendiri',
  'content.publish.all': 'Menerbitkan tulisan',
  'media.create.all': 'Mengunggah gambar dan dokumen',
  'media.update.all': 'Mengubah gambar dan dokumen',
  'ddas.read.assigned': 'Membaca aspirasi',
  'ddas.update.assigned': 'Menangani aspirasi',
  'comments.moderate.all': 'Memeriksa dan menghapus komentar',
  'iam.read.all': 'Melihat akun dan peran',
  'iam.update.all': 'Mengatur akun, unit, dan izin',
  'audit.read.all': 'Melihat riwayat aktivitas',
  'settings.update.all': 'Mengubah tampilan situs dan daftar pengurus',
  'ormawa.update.own': 'Mengubah halaman ORMAWA sendiri',
  'ormawa.publish.own': 'Menerbitkan halaman ORMAWA sendiri',
  'approval.submit.unit': 'Mengajukan tulisan unit untuk disetujui',
  'approval.read.unit': 'Melihat pengajuan unit sendiri',
  'approval.read.all': 'Melihat semua pengajuan',
  'approval.decide.secretary': 'Memutuskan pengajuan pada 36 jam pertama',
  'approval.decide.super_admin': 'Memutuskan pengajuan yang lewat 36 jam',
});
export const recordStatus = named({
  active: 'Aktif',
  inactive: 'Nonaktif',
  suspended: 'Dibekukan',
  archived: 'Diarsipkan',
});
/** Names for recorded activity. Unknown keys stay visible as they are. */
export const activityLabel = (key: string) =>
  ({
    'notification.mark_read': 'Membaca notifikasi',
    'notification.mark_all_read': 'Membaca semua notifikasi',
    'setting.save': 'Mengubah pengaturan situs',
    'permission.set': 'Mengubah izin akses',
    'permission.create': 'Menambah izin akses',
    'ddas.status': 'Mengubah status aspirasi',
    'ddas.public_update': 'Mengirim kabar ke pelapor',
    'ddas.internal_note': 'Menulis catatan aspirasi',
    'ddas.assign': 'Meneruskan aspirasi',
    'ddas.attach': 'Melampirkan file ke aspirasi',
    'ddas.priority': 'Mengubah prioritas aspirasi',
    'ddas.outcome_save': 'Menampilkan hasil aspirasi ke publik',
    'ddas.outcome_remove': 'Menarik hasil aspirasi dari publik',
    'content.save': 'Menyimpan tulisan',
    'content.delete': 'Menghapus tulisan',
    'content.pin': 'Memin berita',
    'content.unpin': 'Melepas pin berita',
    'ddar.save': 'Menerbitkan arsip',
    'ddar.archive': 'Menyembunyikan arsip',
    'ddar.restore': 'Menampilkan arsip lagi',
    'ddar.delete': 'Menghapus arsip',
    'survey.save': 'Membuka survei',
    'survey.close': 'Menutup survei',
    'survey.reopen': 'Membuka survei lagi',
    'approval.submit': 'Mengajukan tulisan',
    'approval.decide': 'Memutuskan tulisan',
    'approval.approved': 'Menyetujui tulisan',
    'approval.changes_requested': 'Meminta perbaikan tulisan',
    'approval.escalated': 'Pengajuan diteruskan ke Super Admin',
    'approval.fallback_approved': 'Tulisan terbit otomatis setelah 48 jam',
    'unit.save': 'Menambah unit DPM',
    'user.create': 'Membuat akun',
    'account.confirm': 'Mengonfirmasi pendaftaran akun',
    'account.reject': 'Menolak pendaftaran akun',
    'period.create': 'Menambah periode',
    'period.activate': 'Mengganti periode aktif',
    'organization.save': 'Menyimpan halaman ORMAWA',
    'ormawa.unit.save': 'Menyimpan unit ORMAWA',
    'ormawa.unit.assign': 'Memasangkan akun ke ORMAWA',
  })[key] ?? key;

/** Who works on a case: a DPM unit, an ORMAWA, or both. */
export const caseHandler = (item: {
  assigned_unit?: string | null;
  assigned_ormawa?: string | null;
}) =>
  [item.assigned_unit, item.assigned_ormawa].filter(Boolean).join(' dan ') ||
  'Belum diteruskan';
