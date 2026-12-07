-- name: ListAdminRoles :many
SELECT
    r.id,
    r.code,
    r.name,
    r.description,
    r.permissions,
    r.is_system,
    r.created_at,
    r.updated_at,
    COUNT(u.id)::bigint AS staff_count
FROM admin_roles r
LEFT JOIN admin_users u ON u.role_id = r.id
GROUP BY r.id
ORDER BY r.is_system DESC, r.id ASC;

-- name: GetAdminRoleByID :one
SELECT
    id,
    code,
    name,
    description,
    permissions,
    is_system,
    created_at,
    updated_at
FROM admin_roles
WHERE id = @id;

-- name: GetAdminRoleByCode :one
SELECT
    id,
    code,
    name,
    description,
    permissions,
    is_system,
    created_at,
    updated_at
FROM admin_roles
WHERE code = LOWER(TRIM(@code::text));

-- name: InsertAdminRole :one
INSERT INTO admin_roles (code, name, description, permissions, is_system)
VALUES (
    LOWER(TRIM(@code::text)),
    TRIM(@name::text),
    TRIM(@description::text),
    @permissions::text[],
    FALSE
)
RETURNING
    id,
    code,
    name,
    description,
    permissions,
    is_system,
    created_at,
    updated_at;

-- name: UpdateAdminRole :one
UPDATE admin_roles
SET name = TRIM(@name::text),
    description = TRIM(@description::text),
    permissions = @permissions::text[],
    updated_at = NOW()
WHERE id = @id
  AND is_system = FALSE
RETURNING
    id,
    code,
    name,
    description,
    permissions,
    is_system,
    created_at,
    updated_at;

-- name: CountStaffByRoleID :one
SELECT COUNT(*)::bigint
FROM admin_users
WHERE role_id = @role_id;

-- name: DeleteAdminRole :execrows
DELETE FROM admin_roles r
WHERE r.id = @id
  AND r.is_system = FALSE
  AND NOT EXISTS (SELECT 1 FROM admin_users u WHERE u.role_id = r.id);

-- name: ListAdminStaff :many
SELECT
    u.id,
    u.email,
    u.display_name,
    u.is_super_admin,
    u.is_active,
    u.role_id,
    r.code AS role_code,
    r.name AS role_name,
    r.permissions AS role_permissions,
    u.last_login_at,
    u.created_at
FROM admin_users u
INNER JOIN admin_roles r ON r.id = u.role_id
ORDER BY u.is_super_admin DESC, u.id ASC;

-- name: InsertAdminStaff :one
INSERT INTO admin_users (email, password_hash, display_name, is_super_admin, is_active, role_id)
VALUES (
    LOWER(TRIM(@email::text)),
    @password_hash::text,
    TRIM(@display_name::text),
    @is_super_admin::boolean,
    @is_active::boolean,
    @role_id::bigint
)
RETURNING
    id,
    email,
    display_name,
    is_super_admin,
    is_active,
    role_id,
    last_login_at,
    created_at;

-- name: UpdateAdminStaff :one
UPDATE admin_users
SET display_name = TRIM(@display_name::text),
    role_id = @role_id::bigint,
    is_super_admin = @is_super_admin::boolean,
    is_active = @is_active::boolean,
    password_hash = CASE WHEN @password_hash::text <> '' THEN @password_hash::text ELSE password_hash END,
    updated_at = NOW()
WHERE id = @id
RETURNING
    id,
    email,
    display_name,
    is_super_admin,
    is_active,
    role_id,
    last_login_at,
    created_at;

-- name: CountActiveSuperAdminsExcluding :one
SELECT COUNT(*)::bigint
FROM admin_users u
INNER JOIN admin_roles r ON r.id = u.role_id
WHERE u.id <> @exclude_id::bigint
  AND u.is_active = TRUE
  AND (u.is_super_admin = TRUE OR r.code = 'super_admin' OR '*' = ANY(r.permissions));
