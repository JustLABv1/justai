# Git repositories

Connect GitHub or GitLab and the chat can answer questions about your
repositories: what an issue or pull request is about, what changed in a commit,
how a part of the code works, or what is open for you right now.

## Connecting an account {#connect}

1. Open **Workspace settings → Tools & integrations → Git**.
2. Under **My Git accounts**, choose **Connect account** and pick GitHub or GitLab
   (GitLab.com or a self-hosted GitLab).
3. Paste an access token. A read-only token is enough: a GitHub fine-grained
   token, or a GitLab personal access token with the `read_api` scope.
4. Optionally tick **Only use this token for selected repositories** and choose
   them with **Load from token**.

The token is stored encrypted and never shown again. You can replace or remove
it at any time.

## Repositories shared with the workspace {#shared}

Owners and admins can share read access to selected repositories with the whole
workspace. You find them under **Shared with the workspace** and can use them in
the chat without a token of your own. You never see the token. Every use of a
shared connection is logged for the owners and admins.

If both your own account and a shared connection can read a repository, your own
account is used.

## Using repositories in the chat {#chat}

- Type **@** in the composer and pick a repository. The chat then looks into
  that repository first.
- Or just ask, for example "What changed in example/app this week?" or "Which
  pull requests are waiting for my review?". You can also paste a link to an
  issue, pull request, commit or file.
- The chat can list repositories, search issues and pull/merge requests, read
  one with its comments and changes, list commits, read files and folders, and
  search code.

## What the chat cannot do {#limits}

The Git tools only read. They cannot create issues, comment, push or merge.
They only reach repositories your token (or a shared connection) can read.

Owners and admins find more about shared connections in
[AI models and tools](/help/owner/models-and-tools#git).
