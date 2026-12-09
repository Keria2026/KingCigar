import { GlassTabs, toast } from "@repo/liquid-glass";
import { Button, Checkbox, Switch } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Shield, Trash2, UserPlus } from "lucide-react";
import { type FormEvent, type ReactElement, useEffect, useId, useMemo, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { PageGuideButton } from "../../components/ui/page-guide";
import {
  adminApiClient,
  type PermissionDefinition,
  type RoleItem,
  type StaffItem,
} from "../../lib/api";
import { useAdminLang, useAdminSession } from "../layout/admin-shell";
import { requireSuccess } from "../operations/action-form";
import { QueryResult } from "../operations/query-result";
import { WorkspaceTable } from "../operations/table";

interface PermissionGroup {
  groupKey: string;
  groupLabel: string;
  items: PermissionDefinition[];
}

function groupCatalog(catalog: readonly PermissionDefinition[]): PermissionGroup[] {
  const groups = new Map<string, PermissionGroup>();
  for (const item of catalog) {
    const existing = groups.get(item.group_key);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.set(item.group_key, {
        groupKey: item.group_key,
        groupLabel: item.group_label,
        items: [item],
      });
    }
  }
  return Array.from(groups.values());
}

/** Super-admin RBAC roles & permission matrix and operator staff management workspace. */
export function RolesPage(): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const { admin, can } = useAdminSession();
  const canManageRoles = can("roles:manage");
  const canManageStaff = can("staff:manage");

  const [tab, setTab] = useState<"roles" | "staff">(canManageRoles ? "roles" : "staff");
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [deletingRole, setDeletingRole] = useState<RoleItem | null>(null);

  const [staffDialogOpen, setStaffDialogOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffItem | null>(null);
  const [deletingStaff, setDeletingStaff] = useState<StaffItem | null>(null);

  useEffect(() => {
    if (tab === "roles" && !canManageRoles && canManageStaff) setTab("staff");
    else if (tab === "staff" && !canManageStaff && canManageRoles) setTab("roles");
  }, [canManageRoles, canManageStaff, tab]);

  const rolesQuery = useQuery({
    queryKey: ["admin-rbac", "roles"],
    enabled: canManageRoles || canManageStaff,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/roles");
      requireSuccess(result);
      return result.data;
    },
  });

  const staffQuery = useQuery({
    queryKey: ["admin-rbac", "staff"],
    enabled: canManageStaff,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/staff");
      requireSuccess(result);
      return result.data?.staff ?? [];
    },
  });

  const catalog = rolesQuery.data?.permission_catalog ?? [];
  const roles = rolesQuery.data?.roles ?? [];
  const labelByKey = useMemo(
    () => new Map(catalog.map((item) => [item.key, item.label])),
    [catalog],
  );
  const queryClient = useQueryClient();

  const deleteRoleMutation = useMutation({
    mutationFn: async (roleId: number) => {
      const result = await adminApiClient.DELETE("/v1/admin/roles/{id}", {
        params: { path: { id: roleId } },
      });
      requireSuccess(result);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-rbac", "roles"] });
      toast.success(zh ? "角色已删除" : "Role deleted");
      setDeletingRole(null);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : zh ? "删除角色失败" : "Failed to delete role",
      );
    },
  });

  const deleteStaffMutation = useMutation({
    mutationFn: async (staffId: number) => {
      const result = await adminApiClient.DELETE("/v1/admin/staff/{id}", {
        params: { path: { id: staffId } },
      });
      requireSuccess(result);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-rbac", "staff"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-rbac", "roles"] }),
      ]);
      toast.success(zh ? "管理员账号已删除" : "Staff account deleted");
      setDeletingStaff(null);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : zh ? "删除管理员账号失败" : "Failed to delete staff",
      );
    },
  });

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-[#0f2140]">
              {zh ? "角色与权限管理" : "Roles & Access Control"}
            </h1>
            <PageGuideButton page="roles" />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {zh
              ? "自定义运营、财务或客服等管理角色，精准分配可操作模块，并创建对应管理员登录账号。"
              : "Define custom operator roles with scoped permissions and manage staff accounts."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === "roles" && canManageRoles ? (
            <Button
              variant="primary"
              aria-haspopup="dialog"
              onClick={() => {
                setEditingRole(null);
                setRoleDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{zh ? "创建角色" : "New role"}</span>
            </Button>
          ) : null}
          {tab === "staff" && canManageStaff ? (
            <Button
              variant="primary"
              aria-haspopup="dialog"
              onClick={() => {
                setEditingStaff(null);
                setStaffDialogOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{zh ? "新增管理员账号" : "New staff account"}</span>
            </Button>
          ) : null}
        </div>
      </div>

      {canManageRoles && canManageStaff ? (
        <div className="admin-filter-bar flex flex-wrap items-center">
          <GlassTabs
            aria-label={zh ? "权限管理分区" : "RBAC sections"}
            size="md"
            value={tab}
            onValueChange={setTab}
            highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
            className="bg-[#ebe5d8]"
            options={[
              {
                value: "roles",
                label: `${zh ? "角色与权限范围" : "Roles"} (${roles.length})`,
              },
              {
                value: "staff",
                label: `${zh ? "管理员账号" : "Staff accounts"} (${staffQuery.data?.length ?? 0})`,
              },
            ]}
          />
        </div>
      ) : null}

      {tab === "roles" && canManageRoles ? (
        <QueryResult query={rolesQuery}>
          {(data) => (
            <WorkspaceTable
              rows={data.roles}
              rowKey={(r) => r.id}
              columns={[
                {
                  label: zh ? "角色名称" : "Role",
                  sortValue: (r) => r.name,
                  cell: (r) => (
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#0f2140]">{r.name}</strong>
                        {r.is_system ? (
                          <Badge className="border-[#dcba83] bg-[#fdfaf3] text-[#6a4c28]">
                            {zh ? "系统内置" : "System"}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="font-mono text-xs text-slate-600">{r.code}</div>
                    </div>
                  ),
                },
                {
                  label: zh ? "职责说明" : "Description",
                  cell: (r) => (
                    <span className="text-xs text-slate-700">{r.description || "—"}</span>
                  ),
                },
                {
                  label: zh ? "权限范围" : "Permissions",
                  cell: (r) =>
                    r.permissions.includes("*") ? (
                      <Badge className="border-[#0f2140] bg-[#0f2140] text-[#dcba83]">
                        {zh ? "全部后台权限 (*)" : "Full access (*)"}
                      </Badge>
                    ) : (
                      <div className="flex max-w-md flex-wrap gap-1">
                        {r.permissions.map((key) => (
                          <Badge
                            key={key}
                            className="border-stone-200 bg-stone-50 font-normal text-slate-700"
                          >
                            {labelByKey.get(key) ?? key}
                          </Badge>
                        ))}
                      </div>
                    ),
                },
                {
                  label: zh ? "绑定账号" : "Staff",
                  align: "right",
                  sortValue: (r) => r.staff_count,
                  cell: (r) => <span className="font-semibold">{r.staff_count}</span>,
                },
                {
                  label: zh ? "操作" : "Actions",
                  align: "right",
                  cell: (r) =>
                    r.is_system ? (
                      <span className="text-xs text-slate-600">
                        {zh ? "内置角色受保护" : "Protected"}
                      </span>
                    ) : (
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-haspopup="dialog"
                          onClick={() => {
                            setEditingRole(r);
                            setRoleDialogOpen(true);
                          }}
                        >
                          <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{zh ? "编辑权限" : "Edit"}</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          aria-haspopup="dialog"
                          disabled={r.staff_count > 0}
                          onClick={() => setDeletingRole(r)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{zh ? "删除" : "Delete"}</span>
                        </Button>
                      </div>
                    ),
                },
              ]}
            />
          )}
        </QueryResult>
      ) : null}

      {tab === "staff" && canManageStaff ? (
        <QueryResult query={staffQuery}>
          {(rows) => (
            <WorkspaceTable
              rows={rows}
              rowKey={(s) => s.id}
              columns={[
                {
                  label: zh ? "管理员" : "Operator",
                  sortValue: (s) => s.display_name,
                  cell: (s) => (
                    <div>
                      <div className="flex items-center gap-2">
                        <strong className="text-[#0f2140]">{s.display_name}</strong>
                        {s.id === admin?.id ? (
                          <Badge className="border-[#dcba83] bg-[#fdfaf3] text-[#6a4c28]">
                            {zh ? "当前登录" : "You"}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate-600">{s.email}</div>
                    </div>
                  ),
                },
                {
                  label: zh ? "所属角色" : "Role",
                  sortValue: (s) => s.role_name,
                  cell: (s) => (
                    <div className="text-xs">
                      <div className="font-semibold text-[#0f2140]">{s.role_name}</div>
                      <div className="font-mono text-slate-600">{s.role_code}</div>
                    </div>
                  ),
                },
                {
                  label: zh ? "状态" : "Status",
                  cell: (s) => (
                    <Badge
                      className={
                        s.is_active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-300 bg-slate-100 text-slate-600"
                      }
                    >
                      {s.is_active ? (zh ? "启用中" : "Active") : zh ? "已停用" : "Disabled"}
                    </Badge>
                  ),
                },
                {
                  label: zh ? "最近登录" : "Last login",
                  align: "right",
                  cell: (s) => (
                    <span className="text-xs text-slate-600">
                      {s.last_login_at
                        ? new Date(s.last_login_at).toLocaleString(zh ? "zh-CN" : "en-US")
                        : zh
                          ? "尚未登录"
                          : "Never"}
                    </span>
                  ),
                },
                {
                  label: zh ? "操作" : "Actions",
                  align: "right",
                  cell: (s) => (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-haspopup="dialog"
                        onClick={() => {
                          setEditingStaff(s);
                          setStaffDialogOpen(true);
                        }}
                      >
                        {zh ? "编辑账号" : "Edit"}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        aria-haspopup="dialog"
                        disabled={s.id === admin?.id}
                        title={
                          s.id === admin?.id
                            ? zh
                              ? "不能删除当前登录账号"
                              : "Cannot delete the currently signed-in account"
                            : undefined
                        }
                        onClick={() => setDeletingStaff(s)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{zh ? "删除" : "Delete"}</span>
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </QueryResult>
      ) : null}

      <RoleEditorDialog
        open={roleDialogOpen}
        role={editingRole}
        catalog={catalog}
        onClose={() => setRoleDialogOpen(false)}
      />

      <AdminDialog
        open={deletingRole !== null}
        title={
          deletingRole
            ? `${zh ? "删除角色" : "Delete role"} · ${deletingRole.name}`
            : zh
              ? "删除角色"
              : "Delete role"
        }
        onClose={() => {
          deleteRoleMutation.reset();
          setDeletingRole(null);
        }}
      >
        {deletingRole ? (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              {zh ? "确认删除自定义角色 " : "Permanently delete custom role "}
              <strong>{deletingRole.name}</strong>（
              <span className="font-mono">{deletingRole.code}</span>）？
              {zh ? "删除后不可恢复。" : "This cannot be undone."}
            </p>
            {deleteRoleMutation.isError ? (
              <p role="alert" className="text-sm text-rose-700">
                {deleteRoleMutation.error.message}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 border-t border-stone-200 pt-3">
              <Button variant="secondary" onClick={() => setDeletingRole(null)}>
                {zh ? "取消" : "Cancel"}
              </Button>
              <Button
                variant="danger"
                disabled={deleteRoleMutation.isPending}
                onClick={() => deleteRoleMutation.mutate(deletingRole.id)}
              >
                {deleteRoleMutation.isPending
                  ? zh
                    ? "删除中…"
                    : "Deleting…"
                  : zh
                    ? "确认删除"
                    : "Delete role"}
              </Button>
            </div>
          </div>
        ) : null}
      </AdminDialog>

      <StaffEditorDialog
        open={staffDialogOpen}
        staff={editingStaff}
        roles={roles}
        onClose={() => setStaffDialogOpen(false)}
      />

      <AdminDialog
        open={deletingStaff !== null}
        title={
          deletingStaff
            ? `${zh ? "删除管理员账号" : "Delete staff account"} · ${deletingStaff.display_name}`
            : zh
              ? "删除管理员账号"
              : "Delete staff account"
        }
        onClose={() => {
          deleteStaffMutation.reset();
          setDeletingStaff(null);
        }}
      >
        {deletingStaff ? (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              {zh ? "确认永久删除管理员账号 " : "Permanently delete staff account "}
              <strong>{deletingStaff.display_name}</strong>（
              <span className="font-mono">{deletingStaff.email}</span>）？
              {zh
                ? "历史审计操作记录将完整保留；系统至少会保留一位启用中的超级管理员。"
                : "Audit history will remain intact; at least one active super admin must remain."}
            </p>
            {deleteStaffMutation.isError ? (
              <p role="alert" className="text-sm text-rose-700">
                {deleteStaffMutation.error.message}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 border-t border-stone-200 pt-3">
              <Button variant="secondary" onClick={() => setDeletingStaff(null)}>
                {zh ? "取消" : "Cancel"}
              </Button>
              <Button
                variant="danger"
                disabled={deleteStaffMutation.isPending}
                onClick={() => deleteStaffMutation.mutate(deletingStaff.id)}
              >
                {deleteStaffMutation.isPending
                  ? zh
                    ? "删除中…"
                    : "Deleting…"
                  : zh
                    ? "确认删除"
                    : "Delete account"}
              </Button>
            </div>
          </div>
        ) : null}
      </AdminDialog>
    </section>
  );
}

function RoleEditorDialog({
  open,
  role,
  catalog,
  onClose,
}: {
  open: boolean;
  role: RoleItem | null;
  catalog: readonly PermissionDefinition[];
  onClose: () => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const queryClient = useQueryClient();
  const formId = useId();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");

  const groups = useMemo(() => groupCatalog(catalog), [catalog]);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (role) {
      setCode(role.code);
      setName(role.name);
      setDescription(role.description);
      setSelected(role.permissions.filter((p) => p !== "*"));
    } else {
      setCode("");
      setName("");
      setDescription("");
      setSelected(["overview:read"]);
    }
  }, [open, role]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (role) {
        const res = await adminApiClient.PATCH("/v1/admin/roles/{id}", {
          params: { path: { id: role.id } },
          body: {
            name: name.trim(),
            description: description.trim(),
            permissions: selected,
          },
        });
        requireSuccess(res);
      } else {
        const res = await adminApiClient.POST("/v1/admin/roles", {
          body: {
            code: code.trim().toLowerCase(),
            name: name.trim(),
            description: description.trim(),
            permissions: selected,
          },
        });
        requireSuccess(res);
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-rbac"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-session"] }),
      ]);
      toast.success(
        role
          ? zh
            ? "角色权限已更新"
            : "Role permissions updated"
          : zh
            ? "自定义角色已创建"
            : "Custom role created",
      );
      onClose();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : zh ? "保存角色失败" : "Failed to save role");
    },
  });

  function togglePermission(key: string) {
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  function toggleGroup(group: PermissionGroup) {
    const groupKeys = group.items.map((item) => item.key);
    const allChecked = groupKeys.every((key) => selected.includes(key));
    setSelected((prev) => {
      if (allChecked) return prev.filter((key) => !groupKeys.includes(key));
      const merged = new Set([...prev, ...groupKeys]);
      return Array.from(merged);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length) {
      setError(zh ? "请至少勾选一项操作权限。" : "Select at least one permission.");
      return;
    }
    setError("");
    saveMutation.mutate();
  }

  return (
    <AdminDialog
      open={open}
      size="lg"
      title={
        role
          ? `${zh ? "编辑角色权限" : "Edit role"} · ${role.name}`
          : zh
            ? "创建自定义角色"
            : "Create custom role"
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5 text-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1 font-medium">
            <label htmlFor={`${formId}-code`}>
              {zh ? "角色标识 Code（唯一英文标识）" : "Role code (unique slug)"}
            </label>
            <Input
              id={`${formId}-code`}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              disabled={Boolean(role)}
              placeholder="fulfillment_clerk"
              pattern="^[a-z][a-z0-9_]{1,47}$"
              required={!role}
            />
          </div>
          <div className="grid gap-1 font-medium">
            <label htmlFor={`${formId}-name`}>{zh ? "角色名称" : "Role name"}</label>
            <Input
              id={`${formId}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={zh ? "例如 履约专员" : "e.g. Fulfillment Clerk"}
              minLength={2}
              required
            />
          </div>
        </div>

        <div className="grid gap-1 font-medium">
          <label htmlFor={`${formId}-desc`}>{zh ? "职责说明" : "Description"}</label>
          <Input
            id={`${formId}-desc`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={
              zh ? "说明该角色在后台可操作的业务范围" : "Describe workspace responsibilities"
            }
            maxLength={240}
          />
        </div>

        <fieldset className="space-y-3 rounded-xl border border-stone-200 bg-[#faf8f4] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="text-sm font-semibold text-[#0f2140] tabular-nums">
              {zh
                ? `勾选权限范围（已选 ${selected.length} 项）`
                : `Permissions (${selected.length} selected)`}
            </legend>
            <div className="flex gap-3 text-xs">
              <button
                type="button"
                className="cursor-pointer font-semibold text-[#1e3872] hover:underline"
                onClick={() => setSelected(catalog.map((item) => item.key))}
              >
                {zh ? "全部勾选" : "Select all"}
              </button>
              <button
                type="button"
                className="cursor-pointer font-semibold text-slate-600 hover:underline"
                onClick={() => setSelected([])}
              >
                {zh ? "清空" : "Clear"}
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {groups.map((group) => {
              const groupAllSelected = group.items.every((item) => selected.includes(item.key));
              return (
                <div
                  key={group.groupKey}
                  className="space-y-2 rounded-xl border border-[#e2ddd2] bg-white p-3.5"
                >
                  <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                    <span className="text-xs font-bold text-[#0f2140]">{group.groupLabel}</span>
                    <button
                      type="button"
                      className="cursor-pointer text-xs font-semibold text-[#1e3872] hover:underline"
                      onClick={() => toggleGroup(group)}
                    >
                      {groupAllSelected
                        ? zh
                          ? "取消本组"
                          : "Unselect group"
                        : zh
                          ? "全选本组"
                          : "Select group"}
                    </button>
                  </div>
                  <div className="space-y-1">
                    {group.items.map((perm) => (
                      <Checkbox
                        key={perm.key}
                        checked={selected.includes(perm.key)}
                        onCheckedChange={() => togglePermission(perm.key)}
                        label={perm.label}
                        description={perm.description}
                        className="w-full items-start py-1"
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-3.5">
          <Button variant="secondary" onClick={onClose}>
            {zh ? "取消" : "Cancel"}
          </Button>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending
              ? zh
                ? "保存中…"
                : "Saving…"
              : role
                ? zh
                  ? "保存权限"
                  : "Save permissions"
                : zh
                  ? "创建角色"
                  : "Create role"}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}

function StaffEditorDialog({
  open,
  staff,
  roles,
  onClose,
}: {
  open: boolean;
  staff: StaffItem | null;
  roles: readonly RoleItem[];
  onClose: () => void;
}): ReactElement {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const queryClient = useQueryClient();
  const formId = useId();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    setPassword("");
    if (staff) {
      setEmail(staff.email);
      setDisplayName(staff.display_name);
      setRoleId(staff.role_id);
      setIsActive(staff.is_active);
    } else {
      setEmail("");
      setDisplayName("");
      const defaultRole = roles.find((r) => !r.is_system) ?? roles[0];
      setRoleId(defaultRole?.id ?? 0);
      setIsActive(true);
    }
  }, [open, roles, staff]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!roleId) {
        throw new Error(zh ? "请选择管理员角色。" : "Select a role.");
      }
      if (staff) {
        const res = await adminApiClient.PATCH("/v1/admin/staff/{id}", {
          params: { path: { id: staff.id } },
          body: {
            display_name: displayName.trim(),
            role_id: roleId,
            is_active: isActive,
            new_password: password,
          },
        });
        requireSuccess(res);
      } else {
        const res = await adminApiClient.POST("/v1/admin/staff", {
          body: {
            email: email.trim(),
            display_name: displayName.trim(),
            password,
            role_id: roleId,
            is_active: isActive,
          },
        });
        requireSuccess(res);
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-rbac"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-session"] }),
      ]);
      toast.success(
        staff
          ? zh
            ? "管理员账号已更新"
            : "Staff account updated"
          : zh
            ? "管理员账号已创建"
            : "Staff account created",
      );
      onClose();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : zh ? "保存账号失败" : "Failed to save account");
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    saveMutation.mutate();
  }

  return (
    <AdminDialog
      open={open}
      title={
        staff
          ? `${zh ? "编辑管理员" : "Edit staff"} · ${staff.display_name}`
          : zh
            ? "新增管理员账号"
            : "New staff account"
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1 font-medium">
            <label htmlFor={`${formId}-email`}>{zh ? "登录邮箱" : "Email"}</label>
            <Input
              id={`${formId}-email`}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={Boolean(staff)}
              placeholder="operator@cigarharbor.example"
              required={!staff}
            />
          </div>
          <div className="grid gap-1 font-medium">
            <label htmlFor={`${formId}-display-name`}>{zh ? "显示名称" : "Display name"}</label>
            <Input
              id={`${formId}-display-name`}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder={zh ? "例如 订单履约主管" : "e.g. Fulfillment Lead"}
              minLength={2}
              required
            />
          </div>
        </div>

        <AdminSelect
          label={zh ? "分配角色" : "Assigned role"}
          value={roleId}
          onValueChange={setRoleId}
          options={roles.map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }))}
        />

        <div className="grid gap-1 font-medium">
          <label htmlFor={`${formId}-password`}>
            {staff
              ? zh
                ? "重置登录密码（留空则保持原密码）"
                : "Reset password (leave blank to keep)"
              : zh
                ? "初始登录密码（至少 6 位）"
                : "Initial password (min 6 chars)"}
          </label>
          <Input
            id={`${formId}-password`}
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={staff ? undefined : 6}
            required={!staff}
            autoComplete="new-password"
          />
        </div>

        <Switch
          checked={isActive}
          onCheckedChange={setIsActive}
          label={zh ? "启用此管理员账号" : "Active staff account"}
          description={
            zh
              ? "关闭后该账号将即时失去后台访问权限。"
              : "Disabling revokes admin access immediately."
          }
        />

        {error ? (
          <p role="alert" className="text-sm font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2.5 border-t border-stone-200 pt-3.5">
          <Button variant="secondary" onClick={onClose}>
            {zh ? "取消" : "Cancel"}
          </Button>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending
              ? zh
                ? "保存中…"
                : "Saving…"
              : staff
                ? zh
                  ? "保存变更"
                  : "Save changes"
                : zh
                  ? "创建账号"
                  : "Create account"}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
