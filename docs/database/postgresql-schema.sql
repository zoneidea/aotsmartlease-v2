BEGIN;

CREATE SCHEMA IF NOT EXISTS dmk_smartspace;
SET LOCAL search_path TO dmk_smartspace, public;

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text UNIQUE,
  display_name text NOT NULL,
  email text NOT NULL,
  password_hash text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'disabled', 'invited')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_lower_uq
  ON app_users (lower(email));

CREATE TABLE IF NOT EXISTS roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Bangkok',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
  code text NOT NULL,
  name text NOT NULL,
  address text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (venue_id, code),
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS levels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES buildings(id) ON DELETE RESTRICT,
  code text NOT NULL,
  name text NOT NULL,
  ordinal integer NOT NULL,
  elevation_m numeric(9,3),
  coordinate_frame jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive', 'survey_required')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (building_id, code),
  UNIQUE (building_id, ordinal),
  CHECK (jsonb_typeof(coordinate_frame) = 'object')
);

CREATE TABLE IF NOT EXISTS media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text,
  storage_provider text NOT NULL DEFAULT 'private_object_storage',
  object_key text,
  public_url text,
  file_name text NOT NULL,
  content_type text NOT NULL,
  size_bytes bigint,
  checksum_sha256 text,
  alt_text text,
  author text,
  source_url text,
  license_name text,
  license_url text,
  visibility text NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public')),
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (size_bytes IS NULL OR size_bytes >= 0),
  CHECK (object_key IS NOT NULL OR public_url IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS media_assets_external_id_uq
  ON media_assets (external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS floor_plan_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  revision_no integer NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'review', 'published', 'archived')),
  canvas_width numeric(12,3),
  canvas_height numeric(12,3),
  coordinate_unit text NOT NULL DEFAULT 'm'
    CHECK (coordinate_unit = 'm'),
  coordinate_frame jsonb NOT NULL,
  background_asset_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  outline_geometry jsonb,
  source_document jsonb,
  change_note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  UNIQUE (level_id, revision_no),
  CHECK (canvas_width IS NULL OR canvas_width > 0),
  CHECK (canvas_height IS NULL OR canvas_height > 0),
  CHECK (jsonb_typeof(coordinate_frame) = 'object'),
  CHECK (outline_geometry IS NULL OR jsonb_typeof(outline_geometry) = 'object'),
  CHECK (source_document IS NULL OR jsonb_typeof(source_document) = 'object')
);
CREATE UNIQUE INDEX IF NOT EXISTS floor_plan_one_published_revision_per_level_uq
  ON floor_plan_revisions (level_id) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS floor_plan_revisions_level_status_idx
  ON floor_plan_revisions (level_id, status, revision_no DESC);

CREATE TABLE IF NOT EXISTS spaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  source_id text,
  space_code text NOT NULL,
  name text NOT NULL,
  zoning text NOT NULL
    CHECK (zoning IN ('F&B', 'Retail', 'Service', 'Bank', 'Lounge', 'Others')),
  status text NOT NULL DEFAULT 'Vacant'
    CHECK (status IN ('Vacant', 'Occupied', 'On Process')),
  area_sqm numeric(12,3),
  entry_geometry jsonb,
  notes text NOT NULL DEFAULT '',
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (btrim(space_code) <> ''),
  CHECK (area_sqm IS NULL OR area_sqm > 0),
  CHECK (jsonb_typeof(tags) = 'array'),
  CHECK (entry_geometry IS NULL OR jsonb_typeof(entry_geometry) = 'object')
);
CREATE UNIQUE INDEX IF NOT EXISTS spaces_space_code_global_uq
  ON spaces (lower(btrim(space_code)));
CREATE UNIQUE INDEX IF NOT EXISTS spaces_source_id_per_level_uq
  ON spaces (level_id, source_id) WHERE source_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS map_features (
  revision_id uuid NOT NULL REFERENCES floor_plan_revisions(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  source_id text,
  feature_type text NOT NULL
    CHECK (feature_type IN ('space', 'facility', 'corridor', 'door', 'barrier', 'entrance', 'amenity', 'detail', 'other')),
  space_id uuid REFERENCES spaces(id) ON DELETE RESTRICT,
  name text NOT NULL DEFAULT '',
  geometry jsonb NOT NULL,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  style jsonb NOT NULL DEFAULT '{}'::jsonb,
  visible boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (revision_id, id),
  CHECK (jsonb_typeof(geometry) = 'object'),
  CHECK (jsonb_typeof(properties) = 'object'),
  CHECK (jsonb_typeof(style) = 'object'),
  CHECK ((feature_type = 'space' AND space_id IS NOT NULL) OR
         (feature_type <> 'space' AND space_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS map_features_source_id_per_revision_uq
  ON map_features (revision_id, source_id) WHERE source_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS map_features_space_per_revision_uq
  ON map_features (revision_id, space_id) WHERE space_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS map_features_type_revision_idx
  ON map_features (feature_type, revision_id);

CREATE TABLE IF NOT EXISTS tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text UNIQUE,
  legal_name text NOT NULL,
  display_name text NOT NULL,
  contact_name text,
  phone text,
  email text,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'inactive')),
  logo_asset_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id text UNIQUE,
  contract_number text NOT NULL UNIQUE,
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE RESTRICT,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  status text NOT NULL
    CHECK (status IN ('Active', 'Expiring', 'Pending', 'Expired')),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  area_sqm numeric(12,3) NOT NULL,
  rental_rate_per_sqm numeric(14,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'THB',
  remark text NOT NULL DEFAULT '',
  contract_asset_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  CHECK (area_sqm > 0),
  CHECK (rental_rate_per_sqm >= 0)
);
CREATE INDEX IF NOT EXISTS leases_space_dates_idx
  ON leases (space_id, starts_on DESC, ends_on DESC);
CREATE INDEX IF NOT EXISTS leases_tenant_dates_idx
  ON leases (tenant_id, starts_on DESC);

CREATE TABLE IF NOT EXISTS lease_security_deposits (
  lease_id uuid PRIMARY KEY REFERENCES leases(id) ON DELETE RESTRICT,
  months smallint NOT NULL CHECK (months > 0),
  status text NOT NULL CHECK (status IN ('Paid', 'Pending')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lease_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid NOT NULL REFERENCES leases(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('Open', 'Settled')),
  issued_on date NOT NULL
);
CREATE INDEX IF NOT EXISTS lease_invoices_recency_idx
  ON lease_invoices (lease_id, issued_on DESC, id DESC);

CREATE TABLE IF NOT EXISTS lease_compliance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id uuid NOT NULL REFERENCES leases(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (length(btrim(kind)) > 0),
  valid_until date NOT NULL,
  asset_id uuid REFERENCES media_assets(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS lease_compliance_validity_idx
  ON lease_compliance_records (lease_id, kind, valid_until DESC);

ALTER TABLE spaces ADD COLUMN IF NOT EXISTS lifecycle_status text NOT NULL DEFAULT 'active'
  CHECK (lifecycle_status IN ('active', 'merged', 'superseded'));

ALTER TABLE leases ADD COLUMN IF NOT EXISTS space_code_at_signing text;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS footprint_at_signing jsonb;
ALTER TABLE leases ADD COLUMN IF NOT EXISTS min_guarantee_rate_per_sqm numeric(14,2) CHECK (min_guarantee_rate_per_sqm >= 0);
UPDATE leases AS lease SET space_code_at_signing = space.space_code
FROM spaces AS space WHERE lease.space_id = space.id AND lease.space_code_at_signing IS NULL;
ALTER TABLE leases ALTER COLUMN space_code_at_signing SET NOT NULL;
CREATE INDEX IF NOT EXISTS leases_signing_space_code_idx ON leases (lower(btrim(space_code_at_signing)));

CREATE TABLE IF NOT EXISTS space_change_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  revision_id uuid NOT NULL REFERENCES floor_plan_revisions(id) ON DELETE RESTRICT,
  event_no bigint NOT NULL CHECK (event_no > 0),
  kind text NOT NULL CHECK (kind IN ('merge', 'split')),
  actor_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  actor_display_name text NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 500),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  restores_merge_id uuid REFERENCES space_change_events(id) ON DELETE RESTRICT,
  reverted_at timestamptz,
  UNIQUE (level_id, event_no)
);

CREATE TABLE IF NOT EXISTS space_change_members (
  event_id uuid NOT NULL REFERENCES space_change_events(id) ON DELETE RESTRICT,
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE RESTRICT,
  direction text NOT NULL CHECK (direction IN ('before', 'after')),
  ordinal integer NOT NULL CHECK (ordinal > 0),
  space_code_snapshot text NOT NULL,
  footprint_snapshot jsonb NOT NULL CHECK (jsonb_typeof(footprint_snapshot) = 'object'),
  PRIMARY KEY (event_id, direction, space_id),
  UNIQUE (event_id, direction, ordinal)
);
CREATE INDEX IF NOT EXISTS space_change_members_space_idx ON space_change_members (space_id, event_id);
CREATE INDEX IF NOT EXISTS space_change_members_code_idx ON space_change_members (lower(btrim(space_code_snapshot)));

CREATE TABLE IF NOT EXISTS space_media (
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  purpose text NOT NULL DEFAULT 'storefront'
    CHECK (purpose IN ('storefront', 'logo', 'document', 'other')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (space_id, asset_id, purpose)
);

CREATE TABLE IF NOT EXISTS zoning_media_defaults (
  venue_id uuid NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
  zoning text NOT NULL
    CHECK (zoning IN ('F&B', 'Retail', 'Service', 'Bank', 'Lounge', 'Others')),
  asset_id uuid NOT NULL REFERENCES media_assets(id) ON DELETE RESTRICT,
  purpose text NOT NULL DEFAULT 'storefront',
  PRIMARY KEY (venue_id, zoning, purpose)
);

CREATE TABLE IF NOT EXISTS monthly_revenue (
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  period date NOT NULL,
  amount numeric(14,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'THB',
  source text NOT NULL DEFAULT 'reported',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (space_id, period, source),
  CHECK (EXTRACT(DAY FROM period) = 1),
  CHECK (amount >= 0)
);
CREATE INDEX IF NOT EXISTS monthly_revenue_period_idx
  ON monthly_revenue (period DESC);

CREATE TABLE IF NOT EXISTS utility_systems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id uuid NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  kind text NOT NULL
    CHECK (kind IN ('power', 'water', 'cooling', 'exhaust')),
  name text NOT NULL,
  reference text NOT NULL,
  reading numeric(16,3),
  unit text,
  status text NOT NULL DEFAULT 'Normal'
    CHECK (status IN ('Normal', 'Active', 'Available', 'Offline')),
  layout_width_m numeric(10,3),
  layout_length_m numeric(10,3),
  diagram_route jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (space_id, reference),
  CHECK (reading IS NULL OR reading >= 0),
  CHECK (layout_width_m IS NULL OR layout_width_m > 0),
  CHECK (layout_length_m IS NULL OR layout_length_m > 0),
  CHECK (jsonb_typeof(diagram_route) = 'array')
);

CREATE TABLE IF NOT EXISTS navigation_graphs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES buildings(id) ON DELETE RESTRICT,
  version_no integer NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'review', 'published', 'archived')),
  change_note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  UNIQUE (building_id, version_no)
);
CREATE UNIQUE INDEX IF NOT EXISTS navigation_graph_one_published_version_uq
  ON navigation_graphs (building_id) WHERE status = 'published';

CREATE TABLE IF NOT EXISTS navigation_nodes (
  graph_id uuid NOT NULL REFERENCES navigation_graphs(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  node_type text NOT NULL
    CHECK (node_type IN ('junction', 'waypoint', 'entrance', 'destination', 'connector_landing', 'anchor')),
  x_m numeric(12,4) NOT NULL,
  y_m numeric(12,4) NOT NULL,
  z_m numeric(12,4),
  name text NOT NULL DEFAULT '',
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (graph_id, id),
  CHECK (jsonb_typeof(properties) = 'object')
);
CREATE INDEX IF NOT EXISTS navigation_nodes_level_idx
  ON navigation_nodes (level_id, graph_id);

CREATE TABLE IF NOT EXISTS navigation_edges (
  graph_id uuid NOT NULL REFERENCES navigation_graphs(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  from_node_id uuid NOT NULL,
  to_node_id uuid NOT NULL,
  edge_type text NOT NULL DEFAULT 'walkway'
    CHECK (edge_type IN ('walkway', 'door', 'stairs', 'elevator', 'escalator', 'ramp', 'connector', 'other')),
  geometry jsonb NOT NULL,
  length_m numeric(12,3),
  bidirectional boolean NOT NULL DEFAULT true,
  accessible boolean NOT NULL DEFAULT true,
  width_m numeric(8,3),
  slope numeric(8,5),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'closed', 'restricted', 'maintenance')),
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (graph_id, id),
  FOREIGN KEY (graph_id, from_node_id) REFERENCES navigation_nodes(graph_id, id) ON DELETE CASCADE,
  FOREIGN KEY (graph_id, to_node_id) REFERENCES navigation_nodes(graph_id, id) ON DELETE CASCADE,
  CHECK (from_node_id <> to_node_id),
  CHECK (jsonb_typeof(geometry) = 'object'),
  CHECK (length_m IS NULL OR length_m > 0),
  CHECK (width_m IS NULL OR width_m > 0),
  CHECK (jsonb_typeof(properties) = 'object')
);
CREATE INDEX IF NOT EXISTS navigation_edges_from_idx
  ON navigation_edges (graph_id, from_node_id);
CREATE INDEX IF NOT EXISTS navigation_edges_to_idx
  ON navigation_edges (graph_id, to_node_id);

CREATE TABLE IF NOT EXISTS localization_anchors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id uuid NOT NULL REFERENCES levels(id) ON DELETE RESTRICT,
  revision_id uuid REFERENCES floor_plan_revisions(id) ON DELETE SET NULL,
  source_id text,
  method text NOT NULL
    CHECK (method IN ('qr', 'image_target', 'ble', 'wifi_rtt', 'uwb', 'visual', 'manual')),
  x_m numeric(12,4) NOT NULL,
  y_m numeric(12,4) NOT NULL,
  z_m numeric(12,4),
  yaw_deg numeric(9,4),
  marker_asset_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  marker_width_m numeric(8,4),
  accuracy_m numeric(8,4),
  status text NOT NULL DEFAULT 'survey_required'
    CHECK (status IN ('active', 'inactive', 'survey_required')),
  install_description text NOT NULL DEFAULT '',
  verified_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (level_id, source_id),
  CHECK (marker_width_m IS NULL OR marker_width_m > 0),
  CHECK (accuracy_m IS NULL OR accuracy_m > 0),
  CHECK (jsonb_typeof(properties) = 'object')
);

CREATE TABLE IF NOT EXISTS admin_settings (
  setting_key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES app_users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  request_id text,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (old_values IS NULL OR jsonb_typeof(old_values) = 'object'),
  CHECK (new_values IS NULL OR jsonb_typeof(new_values) = 'object')
);
CREATE INDEX IF NOT EXISTS audit_log_entity_created_idx
  ON audit_log (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_created_idx
  ON audit_log (actor_id, created_at DESC);

CREATE TABLE IF NOT EXISTS report_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  report_type text NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_asset_id uuid REFERENCES media_assets(id) ON DELETE SET NULL,
  error_message text,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  CHECK (jsonb_typeof(parameters) = 'object'),
  CHECK (attempts >= 0)
);
CREATE INDEX IF NOT EXISTS report_jobs_status_created_idx
  ON report_jobs (status, created_at);

INSERT INTO roles (code, name, description)
VALUES
  ('admin', 'Administrator', 'Workspace configuration and user administration'),
  ('editor', 'Editor', 'Floor plan and commercial record editing'),
  ('viewer', 'Viewer', 'Read-only access to permitted workspace data')
ON CONFLICT (code) DO NOTHING;

-- Master configuration for administrative modules.
CREATE TABLE IF NOT EXISTS terminals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
  code text NOT NULL,
  name text NOT NULL,
  UNIQUE (venue_id, code)
);
CREATE UNIQUE INDEX IF NOT EXISTS terminals_venue_name_uq ON terminals (venue_id, lower(btrim(name)));
ALTER TABLE buildings ADD COLUMN IF NOT EXISTS terminal_id uuid REFERENCES terminals(id) ON DELETE RESTRICT;
ALTER TABLE user_roles ADD COLUMN IF NOT EXISTS scope_label text;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  module_key text NOT NULL CHECK (module_key IN ('editor', 'viewer', 'tenants', 'reports', 'admin')),
  can_view boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_publish boolean NOT NULL DEFAULT false,
  can_delete_export boolean NOT NULL DEFAULT false,
  PRIMARY KEY (role_id, module_key)
);

CREATE TABLE IF NOT EXISTS zone_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  fill_color text NOT NULL CHECK (fill_color ~ '^#[0-9a-fA-F]{6}$'),
  border_color text NOT NULL CHECK (border_color ~ '^#[0-9a-fA-F]{6}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS zone_categories_venue_name_uq ON zone_categories (venue_id, lower(btrim(name)));
ALTER TABLE spaces ADD COLUMN IF NOT EXISTS zone_category_id uuid REFERENCES zone_categories(id) ON DELETE RESTRICT;
ALTER TABLE spaces DROP CONSTRAINT IF EXISTS spaces_zoning_check;
ALTER TABLE zoning_media_defaults DROP CONSTRAINT IF EXISTS zoning_media_defaults_zoning_check;

CREATE TABLE IF NOT EXISTS expiry_alert_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
  label text NOT NULL,
  threshold_days integer NOT NULL CHECK (threshold_days BETWEEN 1 AND 365),
  highlight_color text NOT NULL CHECK (highlight_color ~ '^#[0-9a-fA-F]{6}$'),
  notification_channel text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (venue_id, threshold_days)
);

COMMIT;
