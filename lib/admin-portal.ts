export type Capability =
  | 'ddas'
  | 'ddasAll'
  | 'content'
  | 'contentAll'
  | 'publish'
  | 'approvals'
  | 'media'
  | 'comments'
  | 'iam'
  | 'audit'
  | 'settings'
  | 'superAdmin'
  | 'ormawaPage';
export type AdminPortalSnapshot = {
  me?: {
    id: string;
    name: string;
    email?: string;
    roles: string[];
    unitIds?: string[];
    ormawaUnitIds?: string[];
    can?: Record<Capability, boolean>;
  };
  periods: Array<{
    id: string;
    name: string;
    slug: string;
    is_current: boolean;
    starts_at?: string;
    ends_at?: string | null;
    status: string;
  }>;
  units: Array<{
    id: string;
    period_id: string;
    name: string;
    code: string;
    status: string;
    sort_order: number;
  }>;
  ormawaUnits: Array<{
    id: string;
    name: string;
    code: string;
    description: string;
    status: string;
  }>;
  users: Array<{
    id: string;
    display_name: string;
    email_normalized?: string;
    status: string;
    last_active_at?: string;
    roles: Array<{
      key: string;
      name: string;
      unitId?: string;
      ormawaUnitId?: string;
    }>;
  }>;
  /** Only a Super Admin gets these; null when they could not be read. */
  registrations?: Array<{
    id: string;
    email: string;
    name: string;
    role: string;
    unit: string;
    code?: string;
    member?: boolean;
    createdAt: string;
  }> | null;
  roles: Array<{
    id: string;
    key: string;
    name: string;
    description: string;
    status: string;
  }>;
  permissions: Array<{
    id: string;
    key: string;
    description: string;
    risk_level: string;
    roles: Record<string, boolean>;
  }>;
  contents: Array<{
    id: string;
    title: string;
    slug: string;
    summary: string;
    body: unknown;
    status: string;
    featured?: boolean;
    visibility?: string;
    language?: string;
    content_type?: string;
    content_type_id?: string;
    unit_id?: string;
    unit_name?: string;
    updated_at: string;
    published_at?: string;
  }>;
  approvals: Array<{
    id: string;
    content_id: string;
    title: string;
    summary: string;
    body: unknown;
    content_type?: string;
    unit_name?: string;
    requested_by?: string;
    status: string;
    stage: string;
    decision_source?: string;
    reason?: string;
    created_at: string;
    decision_at?: string;
    secretary_deadline_at: string;
    super_admin_deadline_at: string;
    can_decide: boolean;
  }>;
  contentTypes: Array<{
    id: string;
    key: string;
    name: string;
    route_pattern: string;
    status: string;
  }>;
  ddasCases: Array<{
    id: string;
    ticket_public_id: string;
    status: string;
    subject: string;
    priority: string;
    category?: string | null;
    waiting?: 'first' | 'reply' | 'quiet' | null;
    new_reply?: boolean;
    first_response_at?: string | null;
    finished_at?: string | null;
    rating?: 'helped' | 'partly' | 'not_yet' | null;
    outcome?: { title: string; summary: string; publishedAt: string } | null;
    assigned_unit?: string;
    assigned_unit_id?: string;
    assigned_ormawa?: string;
    assigned_ormawa_unit_id?: string;
    submitted_at: string;
    timeline: Array<{ state: string; message: string; occurredAt: string }>;
  }>;
  comments: Array<{
    id: string;
    thread_id: string;
    parent_id?: string;
    display_mode: string;
    display_name?: string;
    body: string;
    status: string;
    created_at: string;
    resource_type: string;
    resource_key: string;
    report_count: number;
  }>;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    message_safe: string;
    target_path?: string;
    priority: string;
    read_at?: string;
    created_at: string;
  }>;
  organizations: Array<{
    contact_public?: {
      media?: import('./content-media').ContentMedia[];
      programs?: string;
      logo?: string;
    };
    id: string;
    name: string;
    slug: string;
    short_name?: string;
    description: string;
    status: string;
    ormawa_unit_id?: string;
    members: Array<{
      id: string;
      name: string;
      position: string;
      sortOrder: number;
    }>;
  }>;
  media: Array<{
    id: string;
    bucket: string;
    object_path: string;
    original_filename: string;
    mime_type: string;
    byte_size: number;
    status: string;
    alt_default?: string;
    caption_default?: string;
    created_at: string;
  }>;
  settings: Record<string, unknown>;
  surveys: Array<{
    id: string;
    title: string;
    slug: string;
    status: string;
    response_count: number;
    is_open?: boolean;
    results?: Array<{ option: string; count: number }>;
    created_at: string;
  }>;
  audit: Array<{
    id: string;
    occurred_at: string;
    actor_name?: string;
    actor_type: string;
    action: string;
    target_type: string;
    target_id?: string;
    result: string;
    reason?: string;
  }>;
};

export const emptyAdminPortal: AdminPortalSnapshot = {
  periods: [],
  units: [],
  users: [],
  roles: [],
  permissions: [],
  contents: [],
  approvals: [],
  contentTypes: [],
  ddasCases: [],
  comments: [],
  notifications: [],
  organizations: [],
  ormawaUnits: [],
  media: [],
  settings: {},
  surveys: [],
  audit: [],
};

/** A database that does not report abilities yet keeps showing every menu. */
export const can = (data: AdminPortalSnapshot, ability: Capability) =>
  data.me?.can ? data.me.can[ability] : ability !== 'approvals';

/** Cases a handler should look at now: overdue, or with an unread reply. */
export const needsAnswer = (
  item: Pick<AdminPortalSnapshot['ddasCases'][number], 'waiting' | 'new_reply'>,
) => Boolean(item.waiting || item.new_reply);
