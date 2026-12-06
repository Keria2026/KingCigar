export const adminTokenKey = "kc.admin.session";
export const agentTokenKey = "kc.agent.session";

export function adminAuthorization() {
  const token = sessionStorage.getItem(adminTokenKey);
  return token ? `Bearer ${token}` : "";
}
