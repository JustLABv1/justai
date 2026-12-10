# Contributing to JustAI

Thanks for helping improve JustAI. Bug reports, ideas and pull requests are
welcome.

## Before you start

- **Bugs and ideas:** open an issue first, using the templates in
  `.github/ISSUE_TEMPLATE`. For larger changes, describe the plan in the issue
  so we can agree on the approach before you write code.
- **Security issues:** do not open a public issue. Report them privately through
  [GitHub security advisories](https://github.com/JustLABv1/justai/security/advisories/new).
- **Local setup:** see [Local development](README.md#local-development) and the
  developer docs in [`docs/development`](docs/README.md).

## Pull requests

- Keep a pull request to one change and explain why it is needed.
- Run the checks for the parts you touched, for example `pnpm check` in
  `services/frontend` and `go test ./...` in `services/backend`.
- User-facing text needs both German and English strings
  (`services/frontend/lib/i18n`).
- Sign off every commit (see below).

## Licensing of contributions

JustAI is published by JustLAB, the sole proprietorship of Justin Neubert
("JustLAB" below), under the
[GNU Affero General Public License v3.0 only](LICENSE). JustLAB also offers
JustAI under separate commercial terms to organisations that cannot use the
AGPL. To keep that possible, every contribution is made under the two terms
below.

### 1. Developer Certificate of Origin

By signing off a commit you certify the
[Developer Certificate of Origin 1.1](https://developercertificate.org/): that
you wrote the contribution or otherwise have the right to submit it under the
project's license. Add the sign-off with `git commit -s`, which appends:

```
Signed-off-by: Your Name <you@example.com>
```

Use your real name. Pull requests with unsigned commits cannot be merged.

### 2. License grant to JustLAB

You keep the copyright in your contribution. In addition to licensing it under
AGPL-3.0-only, you grant Justin Neubert, trading as JustLAB, a perpetual,
worldwide, non-exclusive, royalty-free, irrevocable license to use, reproduce,
modify, distribute and sublicense your contribution, including under licenses
other than the AGPL (such as commercial licenses for JustAI). This license may
be transferred to a successor of the JustLAB business, for example a company
that takes over JustAI. You also grant JustLAB a matching
license to any of your patents that your contribution necessarily
infringes, limited to the contribution as submitted and its use in JustAI.

You confirm that you are entitled to grant these licenses. If your employer has
rights to your work, make sure they allow this contribution.

JustAI itself stays available under the AGPL; this grant does not change the
license of any released version.

## Code of conduct

Be respectful and constructive. Harassment or personal attacks lead to removal
from the project's spaces.
