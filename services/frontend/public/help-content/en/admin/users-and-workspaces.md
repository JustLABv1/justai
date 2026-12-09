# Users and workspaces

## Users

**Platform admin → Users** lists every account on the instance. Search by name or
email and filter by role (**Standard access** or **Platform admin**).

An account's details show its workspaces, when it was last seen and every
signed-in device. Actions:

| Action | Effect |
| --- | --- |
| **Promote admin** / **Demote admin** | Grants or removes platform admin rights. |
| **Revoke sessions** | Signs the account out on every device, for example on suspected misuse. Single devices can also be signed out. |
| **Delete user** | Deletes the account permanently. Type `DELETE` to confirm. |

Accounts are created by password registration or on first OIDC sign-in – if
**Signup** is allowed in the [platform controls](/help/admin/platform-controls).
Workspace owners can only add people who already have an account.

> Keep at least two platform admins, one of them with a local password, so you
> are not locked out when the identity provider fails.

## Workspaces

**Platform admin → Workspaces** (workspace directory) lists every workspace with
status **Active**, **Suspended** or **Archived**. The details show members and the
number of conversations, endpoints, MCP servers, knowledge sources and
transcriptions.

| Action | Effect |
| --- | --- |
| **Suspend** / **Unsuspend** | Members temporarily cannot use the workspace; content is kept. |
| **Archive** / **Restore** | Hides the workspace, or brings an archived one back. |
| **Transfer ownership** | Sets a new owner (by user ID), for example when the previous owner has left the company. |
| **Delete workspace** | Permanently deletes the workspace and all its data. Type its name to confirm. |
