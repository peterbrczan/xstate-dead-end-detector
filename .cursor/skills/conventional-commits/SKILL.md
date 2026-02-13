---
name: conventional-commits
description: Generates git commit messages following the Conventional Commits specification. Use when the user asks for a commit message, wants to commit changes, or mentions conventional commits.
---

# Conventional Commits

## Format

```
<type>[optional scope]: <description>

[optional body]

[optional footer(s)]
```

## Types

| Type       | Use when                                |
| ---------- | --------------------------------------- |
| `feat`     | New feature (MINOR)                     |
| `fix`      | Bug fix (PATCH)                         |
| `docs`     | Documentation only                      |
| `style`    | Formatting, whitespace (no code change) |
| `refactor` | Code change that is not a fix or feat   |
| `perf`     | Performance improvement                 |
| `test`     | Adding or updating tests                |
| `build`    | Build system, dependencies              |
| `ci`       | CI configuration                        |
| `chore`    | Other changes (no src/test)             |

## Guidelines

- **Description**: Imperative mood, lowercase after colon, no period. Max ~72 chars for first line.
- **Scope**: Optional, lowercase, noun (e.g. `auth`, `api`, `deps`).
- **Body**: Blank line, then wrap at 72 chars. Explain _what_ and _why_.
- **Footer**: `BREAKING CHANGE:` for incompatible changes. `Closes #123` for issues.

## Examples

```
feat: add user login endpoint
feat(auth): add JWT validation
fix: resolve race condition in fetch
docs: update API readme
chore(deps): upgrade xstate to v5
refactor: extract validation to utils
```

## Multiple changes

For mixed changes, prefer the dominant type or split into multiple commits. For initial project setup covering features and tooling, use `feat` or `chore` depending on whether functional code is included.
